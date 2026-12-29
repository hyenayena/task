import {lstatSync, rmSync} from 'node:fs';
import type {Logger, StyledBlock} from '../../../../src/api.js';
import {commandError, line, span} from '../deps/core.js';
import {
	allowedStatuses,
	checkDescription,
	checkFieldKey,
	checkFieldValue,
	checkStatuses,
	checkType,
	descriptionOf,
	fieldOf,
	formFields,
	isAllowedStatus,
	isEpicText,
	isExtraKey,
	listTasks,
	parentOf,
	readStatuses,
	readTask,
	REQUIRED_FIELDS,
	rewriteTask,
	statusesFile,
	statusOf,
	type Task,
	typeOf,
	withDescription,
	withField,
	withoutField,
	withStatus,
	writeStatuses,
} from '../tasks.js';
import type {TaskFormValues} from '../ui/task-form.js';
import {SET_STATUSES_USAGE, SET_USAGE} from './spec.js';
import {checkExtras, sameKey} from './args.js';
import {type Entry, label, labelled} from './text.js';
import type {TaskDeps} from '../commands.js';

export type EditingScope = {
	deps: TaskDeps;
	log: Logger;
	findTask: (project: string, rawId: string | undefined) => Task;
	textOf: (task: Task) => string;
	checkAllowed: (project: string, raw: string | undefined, current?: string) => string;
	requireIsolated: (project: string) => void;
	checkRelation: (task: Task | undefined, project: string, type: string, parent: string | undefined) => string | undefined;
	childrenOf: (project: string, epicId: string, entries?: Entry[]) => Entry[];
	hasParentError: (task: Task, parent: string) => Error;
	hasTasksError: (epic: Task, kids: Entry[]) => Error;
};

/** Changes of an existing task and of a project's statuses. */
export function editing({deps, log, findTask, textOf, checkAllowed, requireIsolated, checkRelation, childrenOf, hasParentError, hasTasksError}: EditingScope) {
	const setDescription = (task: Task, rawValue: string): StyledBlock => {
		const value = checkDescription(rawValue);
		requireIsolated(task.project);
		let before = '';
		rewriteTask(task.file, text => {
			before = descriptionOf(text);
			return withDescription(text, value);
		});
		log.info('task field set', {required: true, added: before === ''});
		return labelled(task, `: description = ${value}${before === '' ? ' (added)' : before === value ? ' (unchanged)' : ''}`);
	};

	const setType = (task: Task, rawValue: string): StyledBlock => {
		const value = checkType(rawValue);
		const text = textOf(task);
		const before = typeOf(text);
		const hadLine = fieldOf(text, 'type') !== undefined;
		const parent = parentOf(text);
		if (value === 'epic' && parent !== undefined) throw hasParentError(task, parent);
		checkRelation(task, task.project, value, undefined);
		requireIsolated(task.project);
		rewriteTask(task.file, t => (value === 'epic' ? withField(t, 'type', 'epic') : withoutField(t, 'type')));
		log.info('task field set', {required: true, added: !hadLine});
		return labelled(task, `: type = ${value}${before === value ? ' (unchanged)' : !hadLine && value === 'epic' ? ' (added)' : ''}`);
	};

	const setParent = (task: Task, rawValue: string): StyledBlock => {
		const text = textOf(task);
		const parent = checkRelation(task, task.project, typeOf(text), rawValue.trim()) as string;
		requireIsolated(task.project);
		const before = parentOf(text);
		rewriteTask(task.file, t => withField(t, 'parent', parent));
		log.info('task field set', {required: true, added: before === undefined});
		return labelled(task, `: parent = ${parent}${before === undefined ? ' (added)' : sameKey(before, parent) ? ' (unchanged)' : ''}`);
	};

	const set = (project: string, rawId: string, rawKey: string, rawValue: string): StyledBlock => {
		const task = findTask(project, rawId);
		if (sameKey(rawKey, 'description')) return setDescription(task, rawValue);
		if (sameKey(rawKey, 'type')) return setType(task, rawValue);
		if (sameKey(rawKey, 'parent')) return setParent(task, rawValue);
		let key: string;
		let value: string;
		if (sameKey(rawKey, 'status')) [key, value] = ['status', checkAllowed(project, rawValue.trim())];
		else [key, value] = [checkFieldKey(rawKey), checkFieldValue(rawValue)];
		requireIsolated(project);
		let before: string | undefined;
		rewriteTask(task.file, text => {
			before = fieldOf(text, key);
			return withField(text, key, value);
		});
		log.info('task field set', {required: !isExtraKey(key), added: before === undefined});
		return labelled(task, `: ${key} = ${value}${before === undefined ? ' (added)' : before === value ? ' (unchanged)' : ''}`);
	};

	const unset = (project: string, rawId: string, rawKey: string): StyledBlock => {
		const task = findTask(project, rawId);
		if ([...REQUIRED_FIELDS, 'description'].some(k => sameKey(k, rawKey))) throw commandError('invalid', `Every task needs ${rawKey.toLowerCase()}; change it with "${SET_USAGE}"`);
		if (sameKey(rawKey, 'type')) {
			requireIsolated(project);
			if (fieldOf(textOf(task), 'type') === undefined) throw commandError('not-found', `${label(task)} has no field type`);
			checkRelation(task, project, 'task', undefined);
			rewriteTask(task.file, text => withoutField(text, 'type'));
			log.info('task field removed');
			return labelled(task, ': removed type (now a task)');
		}
		const key = sameKey(rawKey, 'parent') ? 'parent' : checkFieldKey(rawKey);
		requireIsolated(project);
		if (fieldOf(textOf(task), key) === undefined) throw commandError('not-found', `${label(task)} has no field ${key}`);
		rewriteTask(task.file, text => withoutField(text, key));
		log.info('task field removed');
		return labelled(task, `: removed ${key}`);
	};

	const statuses = (project: string): StyledBlock => {
		const s = readStatuses(deps.md, project);
		const where = s.own ? statusesFile(deps.md, project) : `the default; set its own with "${SET_STATUSES_USAGE}"`;
		return line(span(`Statuses of ${project}`, {bold: true}), ` (${where}): ${allowedStatuses(s).join(', ')}`);
	};

	const setStatuses = (project: string, values: string[]): StyledBlock[] => {
		const list = checkStatuses(values);
		requireIsolated(project);
		const before = readStatuses(deps.md, project);
		writeStatuses(deps.md, project, list);
		log.info('task statuses set', {count: list.length});
		const after = {list, own: true};
		const off = listTasks(deps.md, project).flatMap(t => {
			const text = readTask(t.file);
			const current = text === undefined ? undefined : statusOf(text);
			return current === undefined || current === '' || isAllowedStatus(after, current) ? [] : [`${label(t)} (${current})`];
		});
		return [
			line(span(`Statuses of ${project}`, {bold: true}), `: ${allowedStatuses(before).join(', ')} -> ${allowedStatuses(after).join(', ')}`),
			...(off.length === 0 ? [] : [line(span(`${off.length} task${off.length === 1 ? ' has a status' : 's have statuses'} outside the list: ${off.join(', ')}`, {tone: 'warn'}))]),
		];
	};

	const remove = (project: string, rawId: string): StyledBlock => {
		const task = findTask(project, rawId);
		requireIsolated(project);
		if (!lstatSync(task.file).isFile()) throw new Error(`${task.file} is not a regular file`);
		if (isEpicText(textOf(task))) {
			const kids = childrenOf(project, task.id);
			if (kids.length > 0) throw hasTasksError(task, kids);
		}
		rmSync(task.file);
		log.info('task deleted');
		return line(span('Deleted', {tone: 'ok'}), ` ${label(task)} (${task.file})`);
	};

	const update = (task: Task, values: TaskFormValues, withNewDescription: boolean): void => {
		const taskStatus = checkAllowed(task.project, values.status, statusOf(textOf(task)));
		const type = values.type.trim() === '' ? 'task' : checkType(values.type);
		const parent = checkRelation(task, task.project, type, values.parent.trim() === '' ? undefined : values.parent.trim());
		const description = withNewDescription ? checkDescription(values.description) : undefined;
		const fields = checkExtras(values.fields);
		rewriteTask(task.file, text => {
			let next = withStatus(text, taskStatus);
			next = type === 'epic' ? withField(next, 'type', 'epic') : withoutField(next, 'type');
			next = parent === undefined ? withoutField(next, 'parent') : withField(next, 'parent', parent);
			if (description !== undefined) next = withDescription(next, description);
			for (const old of formFields(text)) if (!fields.some(f => sameKey(f.key, old.key))) next = withoutField(next, old.key);
			for (const f of fields) next = withField(next, f.key, f.value);
			return next;
		});
		log.info('task edited', {fields: fields.length});
	};

	return {update, set, unset, statuses, setStatuses, remove};
}
