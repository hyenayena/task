import type {SpanTone, StyledBlock} from '../../../../src/api.js';
import {line, rule, span, table, textBlock} from '../deps/core.js';
import {allowedStatuses, descriptionOf, fieldOf, fieldsOf, isEpicText, parentOf, readStatuses, REQUIRED_FIELDS, statusOf, type Task, TASK_TYPES} from '../tasks.js';
import {SET_USAGE, STATUS_USAGE} from './spec.js';
import {sameKey} from './args.js';
import {type Entry, label, nameOf, withTone} from './text.js';
import type {TaskDeps} from '../commands.js';

export type ShowingScope = {
	deps: TaskDeps;
	statusToner: () => ((project: string, status: string) => SpanTone | undefined);
	findTask: (project: string, rawId: string | undefined) => Task;
	textOf: (task: Task) => string;
	offListNote: (project: string, status: string | undefined) => string | undefined;
	tasksWithText: (project: string) => Entry[];
	childrenOf: (project: string, epicId: string, entries?: Entry[]) => Entry[];
};

/** One task with its relations. */
export function showing({deps, statusToner, findTask, textOf, offListNote, tasksWithText, childrenOf}: ShowingScope) {
	const statusCounts = (project: string, kids: Entry[]): string => {
		const order = allowedStatuses(readStatuses(deps.md, project));
		const counts = new Map<string, number>();
		for (const k of kids) {
			const s = statusOf(k.text) || '-';
			counts.set(s, (counts.get(s) ?? 0) + 1);
		}
		const rankOf = (s: string): number => (order.includes(s) ? order.indexOf(s) : order.length);
		return [...counts.keys()]
			.sort((a, b) => rankOf(a) - rankOf(b))
			.map(s => `${s} ${counts.get(s)}`)
			.join(', ');
	};

	const relationBlocks = (task: Task, text: string): StyledBlock[] => {
		const {project, id} = task;
		const entries = tasksWithText(project);
		const kids = childrenOf(project, id, entries);
		const parent = parentOf(text);
		const rawType = fieldOf(text, 'type')?.trim() ?? '';
		const warn = (message: string) => line(span(message, {tone: 'warn'}));
		const out: StyledBlock[] = [];
		if (rawType !== '' && !TASK_TYPES.includes(rawType.toLowerCase())) out.push(warn(`Type ${rawType} is not task or epic`));
		if (isEpicText(text)) {
			if (parent !== undefined) out.push(warn(`An epic has no parent; remove it with "task unset ${project} ${id} parent"`));
			if (kids.length === 0) out.push(line(`Tasks: none (add one with "task set ${project} <id> parent ${id}")`));
			else {
				const tone = statusToner();
				out.push(
					line(span(`Tasks (${kids.length}):`, {bold: true})),
					table(
						kids.map(k => {
							const s = statusOf(k.text) || '-';
							return [['  ', span(label(k.task), {tone: 'accent'})], span(s, withTone(tone(project, s))), nameOf(k.task, k.text)];
						}),
					),
					line(`By status: ${statusCounts(project, kids)}`),
				);
			}
			return out;
		}
		if (parent !== undefined) {
			const epic = entries.find(e => sameKey(e.task.id, parent));
			const fix = `; fix it with "task set ${project} ${id} parent <epic-id>" or "task unset ${project} ${id} parent"`;
			if (epic === undefined) out.push(warn(`Parent ${parent} is missing${fix}`));
			else if (!isEpicText(epic.text)) out.push(warn(`Parent ${label(epic.task)} is not an epic${fix}`));
			else out.push(line(span('Parent:', {tone: 'muted'}), ' ', span(label(epic.task), {tone: 'accent'}), `  ${nameOf(epic.task, epic.text)}`));
		}
		if (kids.length > 0) out.push(warn(`${kids.length} task${kids.length === 1 ? ' names' : 's name'} it as parent but it is not an epic`));
		return out;
	};

	const show = (project: string, rawId: string): StyledBlock[] => {
		const task = findTask(project, rawId);
		const text = textOf(task);
		const fields = fieldsOf(text);
		const description = descriptionOf(text);
		const missing = [...REQUIRED_FIELDS.filter(k => !fields.some(f => sameKey(f.key, k))), ...(description === '' ? ['description'] : [])];
		const current = statusOf(text);
		const note = offListNote(project, current);
		return [
			line(span(label(task), {tone: 'accent', bold: true}), '  ', span(nameOf(task, text), {bold: true})),
			rule(),
			line(span('File:', {tone: 'muted'}), ` ${task.file}`),
			...(fields.length === 0 ? [] : [table(fields.map(f => [span(`${f.key}:`, {tone: 'muted'}), f.value]))]),
			...(note === undefined ? [] : [line(span(`Status ${current} is ${note}; set one with "${STATUS_USAGE}"`, {tone: 'warn'}))]),
			...relationBlocks(task, text),
			...(missing.length > 0 ? [line(span(`Missing: ${missing.join(', ')} (set with "${SET_USAGE}")`, {tone: 'warn'}))] : []),
			...(description === '' ? [] : [line(), textBlock(description)]),
		];
	};

	return {show};
}
