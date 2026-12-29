import type {SpanTone, StyledBlock} from '../../../../src/api.js';
import {line, span} from '../deps/core.js';
import {nameIn, type Task, titleOf} from '../tasks.js';

export const SEARCH_FILES_MAX = 5000;

export const LIST_TEXT_MAX = 60;

export const label = (t: Task): string => `${t.project}/${t.id}`;

export const withTone = (tone: SpanTone | undefined): {tone?: SpanTone} => (tone === undefined ? {} : {tone});

export const labelled = (task: Task, rest: string): StyledBlock => line(span(label(task), {bold: true}), rest);

export const nameOf = (t: Task, text: string | undefined): string => (text === undefined ? undefined : nameIn(text)) ?? titleOf(t.name);

export const firstLineOf = (description: string): string =>
	description
		.split('\n')
		.map(l => l.trim().replace(/^#+\s*/, ''))
		.find(l => l !== '') ?? '';

export const cut = (text: string, max: number): string => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

export type Entry = {task: Task; text: string};
