import {commandError} from '../deps/core.js';
import {checkFieldKey, checkFieldValue, checkId, checkProject, checkStatus, checkTitle, checkType, type Field, isExtraKey} from '../tasks.js';
import type {TaskFormAction, TaskFormValues} from '../ui/task-form.js';
import {NEW_USAGE} from './spec.js';

/** What the form in a yena app sends with "save": checked here before anything is written. */
export function readFormSave(v: unknown): {form: string; values: TaskFormValues; action: TaskFormAction} {
	const bad = (what: string): never => {
		throw new Error(`Invalid form: ${what}`);
	};
	if (typeof v !== 'object' || v === null) return bad('save');
	const r = v as Record<string, unknown>;
	const text = (x: unknown, what: string, max = 64 * 1024): string => (typeof x === 'string' && x.length <= max ? x : bad(what));
	const form = text(r['form'], 'form', 64);
	const action = r['action'] === 'discuss' ? 'discuss' : r['action'] === 'save' ? 'save' : bad('action');
	const values = (typeof r['values'] === 'object' && r['values'] !== null ? r['values'] : bad('values')) as Record<string, unknown>;
	const fields = Array.isArray(values['fields']) && values['fields'].length <= 64 ? values['fields'] : bad('fields');
	return {
		form,
		action,
		values: {
			id: text(values['id'], 'id', 200),
			name: text(values['name'] ?? '', 'name', 400),
			status: text(values['status'], 'status', 200),
			type: text(values['type'], 'type', 200),
			parent: text(values['parent'], 'parent', 200),
			description: text(values['description'], 'description'),
			fields: fields.map((f: unknown) => {
				const o = (typeof f === 'object' && f !== null ? f : bad('field')) as Record<string, unknown>;
				return {key: text(o['key'], 'field', 200), value: text(o['value'], 'field')};
			}),
		},
	};
}

export const exactly = (rest: string[], n: number, usage: string) => {
	if (rest.length !== n) throw commandError('usage', `Usage: ${usage}`);
};

export type NewSpec = {project?: string; id?: string; name?: string; status?: string; type?: string; parent?: string; description?: string};

export function parseNew(args: string[]): NewSpec {
	const spec: NewSpec = {};
	let i = 0;
	if (args[0] !== undefined && !args[0].startsWith('--')) spec.project = checkProject(args[i++]);
	for (; i < args.length; i++) {
		const arg = args[i] as string;
		if (arg === '--') {
			i++;
			break;
		}
		if (!arg.startsWith('--')) break;
		const value = args[++i];
		if (value === undefined) throw commandError('usage', `${arg} needs a value. Usage: ${NEW_USAGE}`);
		if (arg === '--name') spec.name = checkTitle(value);
		else if (arg === '--id') spec.id = checkId(value);
		else if (arg === '--status') spec.status = checkStatus(value);
		else if (arg === '--type') spec.type = checkType(value);
		else if (arg === '--parent') spec.parent = checkId(value);
		else throw commandError('usage', `Unknown option ${arg.slice(0, 32)}. Usage: ${NEW_USAGE}`);
	}
	const words = args.slice(i).join(' ').trim();
	if (words !== '') spec.description = words;
	return spec;
}

export const sameKey = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

export function checkExtraKey(key: string, taken: string[]): string {
	checkFieldKey(key);
	if (!isExtraKey(key)) throw commandError('invalid', `${key} is a built-in field`);
	if (taken.some(t => sameKey(t, key))) throw commandError('invalid', `${key} is already there`);
	return key;
}

export function checkExtras(fields: Field[]): Field[] {
	const out: Field[] = [];
	for (const f of fields) {
		if (f.value.trim() === '') continue;
		const key = checkExtraKey(f.key, out.map(o => o.key));
		out.push({key, value: checkFieldValue(f.value, `The value of ${key}`)});
	}
	return out;
}
