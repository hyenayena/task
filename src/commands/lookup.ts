import {commandError} from '../deps/core.js';
import {allowedStatuses, checkId, checkProject, checkStatus, hasProject, isAllowedStatus, isEpicText, listTasks, looksLikeId, parentOf, readStatuses, readTask, type Task} from '../tasks.js';
import {STATUSES_USAGE} from './spec.js';
import {sameKey} from './args.js';
import {type Entry, label} from './text.js';
import type {TaskDeps} from '../commands.js';

export type LookupScope = {
	deps: TaskDeps;
};

/** Finds the task an argument names, and checks its relations and status. */
export function lookup({deps}: LookupScope) {
	const requireIsolated = (project: string) => {
		if (!deps.isolated().includes(project)) {
			const why = process.env.CLAUDECODE
				? ' (a yena run from the chat\'s Bash cannot see the work session, the sandbox hides it: use the console tools, and restart yena to load new module code)'
				: '';
			throw commandError('not-isolated', `${project} is not isolated; run "project isolate ${project}" first${why}`);
		}
	};

	const findTask = (project: string, rawId: string | undefined): Task => {
		const id = checkId(rawId ?? '');
		const task = listTasks(deps.md, project).find(t => t.id.toLowerCase() === id.toLowerCase());
		if (!task && !hasProject(deps.md, project)) throw commandError('not-found', `There is no project ${project}; "project list" shows them`);
		if (!task) throw commandError('not-found', `${project} has no task ${id}; "task list ${project}" lists them`);
		return task;
	};

	const target = (args: string[], usage: string): {project: string; id: string; rest: string[]} => {
		const first = args[0];
		if (first === undefined) throw commandError('usage', `Usage: ${usage}`);
		const after = args.slice(1);
		const slash = first.indexOf('/');
		if (slash >= 0) return {project: checkProject(first.slice(0, slash)), id: checkId(first.slice(slash + 1)), rest: after};
		const isolated = deps.isolated();
		if (hasProject(deps.md, first) || isolated.includes(first) || !looksLikeId(first)) {
			if (after[0] === undefined) throw commandError('usage', `Usage: ${usage}`);
			return {project: checkProject(first), id: after[0], rest: after.slice(1)};
		}
		const shown = first.slice(0, 64);
		if (isolated.length === 0) throw commandError('usage', `No project is isolated; name the project: ${usage}, e.g. <project>/${shown}`);
		if (isolated.length > 1) {
			throw commandError('usage', `Several projects are isolated (${isolated.join(', ')}); name one: <project>/${shown} (${usage})`);
		}
		return {project: isolated[0] as string, id: first, rest: after};
	};

	const textOf = (task: Task): string => {
		const text = readTask(task.file);
		if (text === undefined) throw new Error(`Cannot read ${task.file}`);
		return text;
	};

	const tasksWithText = (project: string): Entry[] =>
		listTasks(deps.md, project).flatMap(task => {
			const text = readTask(task.file);
			return text === undefined ? [] : [{task, text}];
		});

	const childrenOf = (project: string, epicId: string, entries: Entry[] = tasksWithText(project)): Entry[] =>
		entries.filter(e => {
			const parent = parentOf(e.text);
			return parent !== undefined && sameKey(parent, epicId);
		});

	const resolveParent = (project: string, raw: string): Task => {
		const id = checkId(raw.trim());
		const epic = listTasks(deps.md, project).find(t => sameKey(t.id, id));
		if (!epic) throw commandError('not-found', `${project} has no task ${id} to be the parent; "task list ${project}" lists them`);
		const text = readTask(epic.file);
		if (text === undefined || !isEpicText(text)) throw commandError('invalid', `${label(epic)} is not an epic (make it one with "task set ${project} ${epic.id} type epic")`);
		return epic;
	};

	const hasTasksError = (epic: Task, kids: Entry[]): Error =>
		commandError('invalid', `${label(epic)} has tasks: ${kids.map(k => label(k.task)).join(', ')}; unset their parent first ("task unset ${epic.project} <id> parent")`);

	const hasParentError = (task: Task, parent: string): Error =>
		commandError('invalid', `${label(task)} has parent ${parent}; unset it first ("task unset ${task.project} ${task.id} parent")`);

	const checkRelation = (task: Task | undefined, project: string, type: string, parent: string | undefined): string | undefined => {
		if (type === 'epic' && parent !== undefined) throw commandError('invalid', `${task ? label(task) : 'An epic'} is an epic; an epic has no parent`);
		const resolved = parent === undefined ? undefined : resolveParent(project, parent);
		if (task && resolved && sameKey(resolved.id, task.id)) throw commandError('invalid', `${label(task)} cannot be its own parent`);
		if (task && type !== 'epic' && isEpicText(textOf(task))) {
			const kids = childrenOf(project, task.id);
			if (kids.length > 0) throw hasTasksError(task, kids);
		}
		return resolved?.id;
	};

	const allowedText = (project: string): string => allowedStatuses(readStatuses(deps.md, project)).join(', ');

	const checkAllowed = (project: string, raw: string | undefined, current?: string): string => {
		const value = checkStatus(raw);
		if (value === current || isAllowedStatus(readStatuses(deps.md, project), value)) return value;
		throw commandError('invalid', `${value} is not a status of ${project}; use one of: ${allowedText(project)} ("${STATUSES_USAGE}")`);
	};

	const offListNote = (project: string, status: string | undefined): string | undefined =>
		status === undefined || status === '' || isAllowedStatus(readStatuses(deps.md, project), status)
			? undefined
			: `not a status of ${project} (${allowedText(project)})`;

	return {findTask, textOf, offListNote, checkAllowed, requireIsolated, checkRelation, tasksWithText, childrenOf, hasParentError, hasTasksError, allowedText, target};
}
