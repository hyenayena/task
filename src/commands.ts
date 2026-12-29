import {mkdirSync} from 'node:fs';
import path from 'node:path';
import type {Command, Logger, StyledBlock, UiCalls} from '../../../src/api.js';
import {commandError, line, printStyled, span} from './deps/core.js';
import {noopLog} from './deps/host.js';
import {
	checkDescription,
	checkId,
	checkProject,
	checkTitle,
	checkType,
	createTaskFile,
	type Field,
	firstStatus,
	listTasks,
	nextAutoId,
	readStatuses,
	rewriteTask,
	slugOf,
	statusOf,
	type Task,
	tasksDir,
	template,
	titleOf,
	withStatus,
} from './tasks.js';
import type {TaskFormAction, TaskFormValues} from './ui/task-form.js';
import {DELETE_USAGE, LINE, NOTES, SET_STATUSES_USAGE, SET_USAGE, SHOW_USAGE, STATUS_USAGE, STATUSES_USAGE, SUBCOMMANDS, UNSET_USAGE, USAGE} from './commands/spec.js';
import {checkExtras, exactly, readFormSave} from './commands/args.js';
import {label, labelled} from './commands/text.js';
import {listing} from './commands/listing.js';
import {lookup} from './commands/lookup.js';
import {showing} from './commands/show.js';
import {editing} from './commands/edit.js';
import {searching} from './commands/search.js';
import {formCommands} from './commands/form.js';

export type TaskDeps = {
	md: string;
	isolated: () => string[];
	log?: Logger;
	now?: () => Date;
	/** Set in yena's service: the form's calls from a yena app (`registerUi`). */
	registerUi?: (calls: UiCalls) => void;
};

export function createTaskCommand(deps: TaskDeps): Command {
	const log = deps.log ?? noopLog;
	const now = deps.now ?? (() => new Date());
	// Forms open in a yena app, by token: their save runs here, as the console's form would.
	const forms = new Map<string, (values: TaskFormValues, action: TaskFormAction) => void>();
	deps.registerUi?.({
		save: arg => {
			const {form, values, action} = readFormSave(arg);
			const save = forms.get(form);
			if (!save) throw new Error('This form is closed; open it again');
			save(values, action);
		},
	});

	const {statusSpan, statusToner, list} = listing({deps});

	const {findTask, textOf, offListNote, checkAllowed, requireIsolated, checkRelation, tasksWithText, childrenOf, hasParentError, hasTasksError, allowedText, target} = lookup({deps});

	const status = (project: string, rawId: string, next: string | undefined): StyledBlock => {
		const task = findTask(project, rawId);
		if (next === undefined) {
			const current = statusOf(textOf(task));
			if (current === undefined || current === '') return labelled(task, `: no status (set one with "${STATUS_USAGE}")`);
			const note = offListNote(project, current);
			return line(span(label(task), {bold: true}), ': ', statusSpan(project, current), ...(note === undefined ? [] : [span(` (${note})`, {tone: 'warn'})]));
		}
		const value = checkAllowed(project, next);
		requireIsolated(project);
		let before: string | undefined;
		rewriteTask(task.file, text => {
			before = statusOf(text);
			return withStatus(text, value);
		});
		log.info('task status set', {status: value});
		return before === value
			? line(span(label(task), {bold: true}), ': ', statusSpan(project, value), ' (unchanged)')
			: line(span(label(task), {bold: true}), `: ${before || 'no status'} -> `, statusSpan(project, value));
	};

	const create = (p: {project: string; id?: string; name?: string; status?: string; type?: string; parent?: string; description: string; fields?: Field[]}): {task: Task; file: string} => {
		requireIsolated(p.project);
		const existing = listTasks(deps.md, p.project);
		const id = p.id === undefined ? nextAutoId(existing) : checkId(p.id);
		const clash = existing.find(t => t.id.toLowerCase() === id.toLowerCase());
		if (clash) throw commandError('invalid', `${p.project} already has task ${id}: ${clash.file}`);
		const type = p.type === undefined ? 'task' : checkType(p.type);
		const parent = checkRelation(undefined, p.project, type, p.parent);
		const description = checkDescription(p.description);
		const taskStatus = p.status === undefined ? firstStatus(readStatuses(deps.md, p.project)) : checkAllowed(p.project, p.status);
		const title = p.name === undefined ? titleOf(slugOf(description) || 'task') : checkTitle(p.name);
		const name = slugOf(title) || slugOf(description) || 'task';
		const fields = checkExtras(p.fields ?? []);
		const dir = tasksDir(deps.md, p.project);
		mkdirSync(dir, {recursive: true});
		const file = path.join(dir, `${id}_${name}.md`);
		createTaskFile(file, template({project: p.project, title, date: now().toISOString().slice(0, 10), status: taskStatus, type, ...(parent !== undefined && {parent}), description, fields}));
		log.info('task created', {auto: p.id === undefined, fields: fields.length, epic: type === 'epic', child: parent !== undefined});
		return {task: {project: p.project, id, name, file}, file};
	};

	const {show} = showing({deps, statusToner, findTask, textOf, offListNote, tasksWithText, childrenOf});

	const {update, set, unset, statuses, setStatuses, remove} = editing({deps, log, findTask, textOf, checkAllowed, requireIsolated, checkRelation, childrenOf, hasParentError, hasTasksError});

	const {search} = searching({deps, log, statusToner});

	const {newTask, edit} = formCommands({deps, log, forms, findTask, textOf, requireIsolated, allowedText, target, create, update});

	return {
		name: 'task',
		description: 'Task files in project docs: fill and edit them, search them',
		usage: USAGE,
		args: [{name: 'subcommand', description: 'What to do; see the subcommands'}],
		notes: NOTES,
		agent: 'safe',
		subcommands: SUBCOMMANDS,
		async run(args, ctx) {
			const [sub, ...rest] = args;
			switch (sub) {
				case undefined:
				case 'help':
					return ctx.showHelp ? ctx.showHelp() : ctx.print(USAGE);
				case 'list':
				case 'ls':
					printStyled(ctx, list(rest));
					return;
				case 'new':
					return newTask(rest, ctx);
				case 'show': {
					const t = target(rest, SHOW_USAGE);
					exactly(t.rest, 0, SHOW_USAGE);
					printStyled(ctx, show(t.project, t.id));
					return;
				}
				case 'edit':
					return edit(rest, ctx);
				case 'set': {
					const t = target(rest, SET_USAGE);
					if (t.rest.length < 2) throw commandError('usage', `Usage: ${SET_USAGE}`);
					printStyled(ctx, [set(t.project, t.id, t.rest[0] as string, t.rest.slice(1).join(' '))]);
					return;
				}
				case 'unset': {
					const t = target(rest, UNSET_USAGE);
					exactly(t.rest, 1, UNSET_USAGE);
					printStyled(ctx, [unset(t.project, t.id, t.rest[0] as string)]);
					return;
				}
				case 'status': {
					const t = target(rest, STATUS_USAGE);
					if (t.rest.length > 1) throw commandError('usage', `Usage: ${STATUS_USAGE}`);
					printStyled(ctx, [status(t.project, t.id, t.rest[0])]);
					return;
				}
				case 'statuses':
					exactly(rest, 1, STATUSES_USAGE);
					printStyled(ctx, [statuses(checkProject(rest[0]))]);
					return;
				case 'set-statuses':
					if (rest.length < 2) throw commandError('usage', `Usage: ${SET_STATUSES_USAGE}`);
					printStyled(ctx, setStatuses(checkProject(rest[0]), rest.slice(1)));
					return;
				case 'delete':
				case 'rm': {
					const t = target(rest, DELETE_USAGE);
					exactly(t.rest, 0, DELETE_USAGE);
					printStyled(ctx, [remove(t.project, t.id)]);
					return;
				}
				case 'search':
					printStyled(ctx, search(rest));
					return;
				default:
					throw commandError('usage', `Unknown subcommand: ${sub.slice(0, 64)}. Usage: ${LINE}`);
			}
		},
	};
}
