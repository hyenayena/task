import {randomUUID} from 'node:crypto';
import type {CommandContext, Logger} from '../../../../src/api.js';
import {commandError, line, printStyled, span} from '../deps/core.js';
import {checkProject, descriptionOf, type Field, firstStatus, formFields, isOneLine, listTasks, nextAutoId, parentOf, readStatuses, statusOf, type Task, typeOf} from '../tasks.js';
import type {TaskFormAction, TaskFormSpec, TaskFormValues} from '../ui/task-form.js';
import {EDIT_USAGE, NEW_USAGE, SET_USAGE, UNSET_USAGE} from './spec.js';
import {checkExtraKey, exactly, type NewSpec, parseNew} from './args.js';
import {cut, firstLineOf, label, LIST_TEXT_MAX} from './text.js';
import type {TaskDeps} from '../commands.js';

// The console's own view, or a yena app's (its run has a signal, and the form shows there).
export const canShowForm = (ctx: CommandContext): boolean => (ctx.mount !== undefined && !ctx.headless && ctx.signal === undefined) || ctx.view !== undefined;

export const discussMessage = (name: string, file: string): string =>
	`Let's discuss task ${name} (${file}). Read it, ask me what is unclear and suggest what to add or change; change the task only after I agree.`;

export type FormCommandsScope = {
	deps: TaskDeps;
	log: Logger;
	forms: Map<string, (values: TaskFormValues, action: TaskFormAction) => void>;
	findTask: (project: string, rawId: string | undefined) => Task;
	textOf: (task: Task) => string;
	requireIsolated: (project: string) => void;
	allowedText: (project: string) => string;
	target: (args: string[], usage: string) => {project: string; id: string; rest: string[]};
	create: (p: {project: string; id?: string; name?: string; status?: string; type?: string; parent?: string; description: string; fields?: Field[]}) => {task: Task; file: string};
	update: (task: Task, values: TaskFormValues, withNewDescription: boolean) => void;
};

/** `task new` and `task edit`: with the form where it can show, else from the arguments. */
export function formCommands({deps, log, forms, findTask, textOf, requireIsolated, allowedText, target, create, update}: FormCommandsScope) {
	const openForm = async (ctx: CommandContext, project: string, existing: Task | undefined, preset: NewSpec): Promise<void> => {
		requireIsolated(project);
		const ui = await import('../ui/task-form.js');
		const text = existing ? textOf(existing) : undefined;
		const body = text === undefined ? undefined : descriptionOf(text);
		const editableDescription = body === undefined || body === '' || isOneLine(body);
		let saved: {task: Task; action: TaskFormAction} | undefined;
		let host: unknown;
		const spec: TaskFormSpec = {
			title: existing ? `Edit task · ${label(existing)}` : `New task · ${project}`,
			project,
			id: existing?.id ?? preset.id ?? nextAutoId(listTasks(deps.md, project)),
			isNew: existing === undefined,
			status: (text && statusOf(text)) || preset.status || firstStatus(readStatuses(deps.md, project)),
			statusHint: `one of: ${allowedText(project)}`,
			type: (text && typeOf(text)) || preset.type || 'task',
			typeHint: 'task or epic',
			parent: (text && parentOf(text)) || preset.parent || '',
			parentHint: `id of an epic in ${project} (empty: none)`,
			description: editableDescription ? body || preset.description || '' : `${cut(firstLineOf(body ?? ''), LIST_TEXT_MAX)} (${(body ?? '').split('\n').length} lines: edit the file)`,
			descriptionReadOnly: !editableDescription,
			fields: text ? formFields(text) : [],
			namePlaceholder: preset.name ?? 'spaces allowed; the file name is its kebab-case form; default: the first words of the description',
			validateKey: (key, taken) => {
				try {
					checkExtraKey(key, taken);
					return undefined;
				} catch (error) {
					return (error as Error).message;
				}
			},
			save: values => {
				if (existing) {
					update(existing, values, editableDescription);
					saved = {task: existing, action: 'save'};
					return;
				}
				const name = values.name || preset.name;
				const made = create({
					project,
					...(values.id !== '' && {id: values.id}),
					...(name && {name}),
					status: values.status,
					...(values.type.trim() !== '' && {type: values.type}),
					...(values.parent.trim() !== '' && {parent: values.parent.trim()}),
					description: values.description,
					fields: values.fields,
				});
				saved = {task: made.task, action: 'save'};
			},
			onDone: action => {
				if (saved) saved.action = action;
			},
		};
		if (!ctx.mount && ctx.view) {
			// A yena app's form: its save comes back as a call while the view is open (the token is this form's).
			const form = randomUUID();
			forms.set(form, (values, action) => {
				spec.save(values);
				spec.onDone(action);
			});
			const {save: _save, validateKey: _validate, onDone: _done, submit: _submit, ...plain} = spec;
			try {
				await ctx.view({kind: 'module', data: {module: 'task', view: 'form', props: {...plain, form}}});
			} finally {
				forms.delete(form);
			}
		} else {
			await ctx.mount!(control => {
				host = control.host;
				return ui.taskForm(control, spec);
			}, {target: 'panel'});
		}
		if (!saved) {
			ctx.print(existing ? `${label(existing)} not changed.` : 'No task created.');
			return;
		}
		printStyled(ctx, [line(span(existing ? 'Saved' : 'Created', {tone: 'ok'}), ` ${label(saved.task)}: ${saved.task.file}`)]);
		if (saved.action !== 'discuss') return;
		const message = discussMessage(label(saved.task), saved.task.file);
		const runLine = (host as {runLine?: unknown} | undefined)?.runLine;
		const sent = typeof runLine === 'function' && runLine.call(host, `chat send ${message}`) === true;
		log.info('task discuss', {sent});
		if (!sent) ctx.print(`No chat to discuss it in (no chat provider is installed). Ask the assistant: ${message}`);
	};

	const newTask = async (args: string[], ctx: CommandContext): Promise<void> => {
		const spec = parseNew(args);
		if (spec.description !== undefined) {
			if (spec.project === undefined) throw commandError('usage', `Usage: ${NEW_USAGE}`);
			printStyled(ctx, [line(span('Created ', {decor: true, tone: 'ok'}), create({...spec, project: spec.project, description: spec.description}).file)]);
			return;
		}
		if (!canShowForm(ctx)) throw commandError('usage', `A task needs a description. Usage: ${NEW_USAGE} (without a description it opens a form, in the app only)`);
		let project = spec.project;
		if (project === undefined) {
			const isolated = deps.isolated();
			if (isolated.length === 0) throw commandError('not-isolated', 'No project is isolated; run "project isolate <name>" first');
			if (isolated.length === 1) project = isolated[0];
			else if (!ctx.mount && ctx.dialog) {
				project = await ctx.dialog.prompt({kind: 'choice', label: 'New task · which project?', choices: isolated.slice(0, 50)});
				if (project === undefined) return;
			} else {
				const ui = await import('../ui/task-form.js');
				await ctx.mount!(control => ui.projectPicker(control, isolated, picked => void (project = picked)), {target: 'panel'});
				if (project === undefined) return;
			}
		}
		await openForm(ctx, checkProject(project), undefined, spec);
	};

	const edit = async (args: string[], ctx: CommandContext): Promise<void> => {
		const {project, id, rest} = target(args, EDIT_USAGE);
		exactly(rest, 0, EDIT_USAGE);
		const task = findTask(project, id);
		if (!canShowForm(ctx)) throw commandError('usage', `"task edit" opens a form in the app; change fields with "${SET_USAGE}" and "${UNSET_USAGE}"`);
		await openForm(ctx, project, task, {});
	};

	return {newTask, edit};
}
