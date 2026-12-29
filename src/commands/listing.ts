import type {SpanTone, StyledBlock} from '../../../../src/api.js';
import {commandError, line, span, table} from '../deps/core.js';
import {ARCHIVED_STATUS, checkProject, isEpicText, listTasks, parentOf, readStatuses, readTask, statusOf, type Task, tasksDir} from '../tasks.js';
import {LIST_USAGE} from './spec.js';
import {cut, LIST_TEXT_MAX, nameOf, withTone} from './text.js';
import type {TaskDeps} from '../commands.js';

export type ListingScope = {
	deps: TaskDeps;
};

/** The lists of tasks, epics with their tasks under them. */
export function listing({deps}: ListingScope) {
	const info = (t: Task): {status: string; text: string; epic: boolean; parent: string | undefined} => {
		const text = readTask(t.file);
		if (text === undefined) return {status: '?', text: nameOf(t, undefined), epic: false, parent: undefined};
		return {
			status: statusOf(text) || '-',
			text: cut(nameOf(t, text), LIST_TEXT_MAX),
			epic: isEpicText(text),
			parent: parentOf(text),
		};
	};

	const ordered = <R extends {task: Task; epic: boolean; parent: string | undefined}>(found: R[], shown: R[]): {row: R; indent: string; flag: string}[] => {
		const key = (project: string, id: string): string => `${project}/${id.toLowerCase()}`;
		const byId = new Map(found.map(r => [key(r.task.project, r.task.id), r]));
		const visible = new Set(shown);
		const kids = new Map<R, R[]>();
		const top: {row: R; flag: string}[] = [];
		for (const r of shown) {
			if (r.epic || r.parent === undefined) {
				top.push({row: r, flag: ''});
				continue;
			}
			const p = byId.get(key(r.task.project, r.parent));
			let flag: string;
			if (p === undefined) flag = `(parent ${r.parent} missing)`;
			else if (!p.epic) flag = `(parent ${p.task.id} is not an epic)`;
			else if (!visible.has(p)) flag = `(epic ${p.task.id} is archived)`;
			else {
				kids.set(p, [...(kids.get(p) ?? []), r]);
				continue;
			}
			top.push({row: r, flag});
		}
		return top.flatMap(t => [{...t, indent: ''}, ...(kids.get(t.row) ?? []).map(k => ({row: k, indent: '  ', flag: ''}))]);
	};

	const statusToner = (): ((project: string, status: string) => SpanTone | undefined) => {
		const lists = new Map<string, string[]>();
		return (project, status) => {
			if (status === ARCHIVED_STATUS || status === '-' || status === '?') return 'muted';
			let list = lists.get(project);
			if (list === undefined) {
				list = readStatuses(deps.md, project).list.filter(s => s !== ARCHIVED_STATUS);
				lists.set(project, list);
			}
			if (status === list.at(-1)) return 'ok';
			return status === list[0] ? undefined : 'warn';
		};
	};

	const statusSpan = (project: string, status: string) => span(status, withTone(statusToner()(project, status)));

	const list = (args: string[]): StyledBlock[] => {
		const all = args.includes('--all');
		const rest = args.filter(a => a !== '--all');
		if (rest.length > 1 || rest[0]?.startsWith('--')) throw commandError('usage', `Usage: ${LIST_USAGE}`);
		if (rest.length === 1) return listOne(checkProject(rest[0]), all, false);
		let projects = deps.isolated();
		if (projects.length === 0) projects = [...new Set(listTasks(deps.md).map(t => t.project))].sort();
		if (projects.length === 0) return [line(`No tasks in ${deps.md}`)];
		return projects.flatMap((p, i) => [...(i > 0 ? [line()] : []), ...listOne(p, all, true)]);
	};

	const listOne = (project: string, all: boolean, titled: boolean): StyledBlock[] => {
		const where = tasksDir(deps.md, project);
		const head = titled ? [line(span(project, {bold: true}))] : [];
		const found = listTasks(deps.md, project).map(t => ({task: t, ...info(t)}));
		if (found.length === 0) return [...head, line(`No tasks in ${where}`)];
		const shown = all ? found : found.filter(r => r.status !== ARCHIVED_STATUS);
		const hidden = found.length - shown.length;
		const note = hidden > 0 ? `${hidden} archived hidden (task list ${project} --all)` : '';
		if (shown.length === 0) return [...head, line(`No open tasks in ${where}; ${note}`)];
		const tone = statusToner();
		const rows = ordered(found, shown).map(({row: r, indent, flag}) => [
			[indent, ...(r.epic ? [span('[epic] ', {tone: 'accent', bold: true})] : []), span(r.task.id, {tone: 'accent'})],
			span(r.status, withTone(tone(project, r.status))),
			r.text,
			span(flag, {tone: 'warn'}),
		]);
		return [...head, table(rows, {head: ['Task', 'Status', 'Name', ''], flex: 2}), ...(note === '' ? [] : [line(span(note, {tone: 'muted'}))])];
	};

	return {statusSpan, statusToner, list};
}
