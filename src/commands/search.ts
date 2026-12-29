import type {Logger, SpanTone, StyledBlock} from '../../../../src/api.js';
import {commandError, decorLine, line, span} from '../deps/core.js';
import {rank} from '../search.js';
import {checkProject, checkStatus, listTasks, readTask, statusOf} from '../tasks.js';
import {SEARCH_LIMIT, SEARCH_LIMIT_MAX, SEARCH_USAGE} from './spec.js';
import {cut, label, LIST_TEXT_MAX, nameOf, SEARCH_FILES_MAX, withTone} from './text.js';
import type {TaskDeps} from '../commands.js';

export type SearchingScope = {
	deps: TaskDeps;
	log: Logger;
	statusToner: () => ((project: string, status: string) => SpanTone | undefined);
};

/** `task search` */
export function searching({deps, log, statusToner}: SearchingScope) {
	const search = (args: string[]): StyledBlock[] => {
		let project: string | undefined;
		let wanted: string | undefined;
		let limit = SEARCH_LIMIT;
		const rest: string[] = [];
		for (let i = 0; i < args.length; i++) {
			const arg = args[i] as string;
			if (arg === '--') {
				rest.push(...args.slice(i + 1));
				break;
			}
			if (arg === '--project') project = checkProject(args[++i]);
			else if (arg === '--status') wanted = checkStatus(args[++i]);
			else if (arg === '--limit') {
				const n = Number(args[++i]);
				if (!Number.isInteger(n) || n < 1 || n > SEARCH_LIMIT_MAX) throw commandError('invalid', `--limit is a number from 1 to ${SEARCH_LIMIT_MAX}`);
				limit = n;
			} else if (arg.startsWith('--')) throw commandError('usage', `Unknown option ${arg.slice(0, 32)}. Usage: ${SEARCH_USAGE}`);
			else rest.push(arg);
		}
		if (rest.length === 0) throw commandError('usage', `Usage: ${SEARCH_USAGE}`);
		const query = rest.map(w => (/\s/u.test(w) ? `"${w.replace(/"/g, '')}"` : w)).join(' ');
		const texts = listTasks(deps.md)
			.slice(0, SEARCH_FILES_MAX)
			.flatMap(task => {
				const text = readTask(task.file);
				return text === undefined ? [] : [{task, text}];
			})
			.filter(t => wanted === undefined || statusOf(t.text) === wanted);
		const hits = rank(texts, query, {...(project !== undefined && {project}), limit});
		log.info('task search', {tasks: texts.length, hits: hits.length});
		const among = `${texts.length} task${texts.length === 1 ? '' : 's'}${wanted === undefined ? '' : ` with status ${wanted}`}`;
		const shownQuery = cut(query, LIST_TEXT_MAX);
		if (hits.length === 0) return [line(`No tasks match ${shownQuery} among ${among}.`)];
		const out = [line(span(`Tasks matching ${shownQuery} (${hits.length} of ${among}, best first):`, {bold: true}))];
		const textOfHit = new Map(texts.map(t => [t.task, t.text]));
		const tone = statusToner();
		hits.forEach((h, i) => {
			const text = textOfHit.get(h.task);
			const state = (text === undefined ? undefined : statusOf(text)) || '-';
			if (i > 0) out.push(decorLine());
			out.push(
				line(
					span(`${i + 1}.`, {tone: 'muted'}),
					' ',
					span(label(h.task), {tone: 'accent'}),
					`  ${nameOf(h.task, text)}  `,
					span(`[${state}]`, withTone(tone(h.task.project, state))),
					'  ',
					span(`(score ${h.score})`, {tone: 'muted'}),
				),
				line('   ', span(h.task.file, {tone: 'muted'})),
			);
			if (h.summary !== '') out.push(line(`   ${h.summary}`));
			for (const l of h.lines) out.push(line('   ', span(`L${l.line}:`, {tone: 'muted'}), ` ${l.text}`));
		});
		return out;
	};

	return {search};
}
