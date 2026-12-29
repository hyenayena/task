import type {Subcommand} from '../../../../src/api.js';
import {ARCHIVED_STATUS, DEFAULT_STATUSES} from '../tasks.js';

/** The help of the task command: usage lines and the subcommands with their arguments. */
export const NEW_USAGE = 'task new [project] [--id <id>] [--name <name>] [--status <status>] [--type task|epic] [--parent <epic-id>] [description…]';

export const STATUS_USAGE = 'task status [project] <id> [status]';

export const STATUSES_USAGE = 'task statuses <project>';

export const SET_STATUSES_USAGE = 'task set-statuses <project> <status…>';

export const SHOW_USAGE = 'task show [project] <id>';

export const EDIT_USAGE = 'task edit [project] <id>';

export const SET_USAGE = 'task set [project] <id> <field> <value…>';

export const UNSET_USAGE = 'task unset [project] <id> <field>';

export const DELETE_USAGE = 'task delete [project] <id>';

export const LIST_USAGE = 'task list [project] [--all]';

export const SEARCH_USAGE = 'task search [--project <project>] [--status <status>] [--limit <n>] <query>…';

export const LINE = 'task list | new | show | edit | set | unset | status | statuses | set-statuses | delete | search (task help for details)';

export const USAGE = 'task <subcommand>';

export const SEARCH_LIMIT = 10;

export const SEARCH_LIMIT_MAX = 50;

export const PROJECT = {name: 'project', description: 'A project in the docs hub'};

export const PROJECT_OPT = {name: 'project', description: 'The project (default: the one isolated project); or <project>/<id> as one word'};

export const ID = {name: 'id', description: 'The task id (TASK-1); case does not matter'};

export const SUBCOMMANDS: Subcommand[] = [
	{
		name: 'list',
		aliases: ['ls'],
		usage: LIST_USAGE,
		description: 'List the tasks of a project, or of the isolated ones',
		args: [{name: 'project', description: 'The project (default: the isolated ones, or every project when none is)'}],
		options: [{name: '--all', description: `Also the archived ones (status ${ARCHIVED_STATUS})`}],
		agent: 'safe',
	},
	{
		name: 'new',
		usage: NEW_USAGE,
		description: 'Create a task (without a description: fill it in a form)',
		args: [
			{name: 'project', description: 'The project; required with a description'},
			{name: 'description', description: 'The text of the task: the rest of the line'},
		],
		options: [
			{name: '--id', value: '<id>', description: 'The id (default: the next TASK-<n>)'},
			{name: '--name', value: '<name>', description: 'The name (default: the first words of the description)'},
			{name: '--status', value: '<status>', description: "One of the project's statuses (default: the first)"},
			{name: '--type', value: '<type>', description: 'task (default) or epic: an epic groups tasks'},
			{name: '--parent', value: '<epic-id>', description: 'The epic this task belongs to (same project)'},
		],
		notes: [
			'A name with spaces goes in quotes: --name "Fix login bug"; the file name is its kebab-case form (fix-login-bug)',
			'Without a description, in the app: opens a form to fill it',
			'Epics: one level; only a task has a parent, and it must be an epic of the same project',
		],
		agent: 'safe',
	},
	{name: 'show', usage: SHOW_USAGE, description: "Show a task's fields and file", args: [PROJECT_OPT, ID], agent: 'safe'},
	{name: 'edit', usage: EDIT_USAGE, description: 'Edit a task in a form (in the app)', args: [PROJECT_OPT, ID], agent: 'deny'},
	{
		name: 'set',
		usage: SET_USAGE,
		description: 'Set a field of a task: status, description or any other',
		args: [PROJECT_OPT, ID, {name: 'field', description: 'The field name'}, {name: 'value', description: 'The value: the rest of the line'}],
		notes: [
			'type epic|task: an epic groups tasks; it cannot have a parent',
			'parent <epic-id>: put the task under an epic of the same project',
			'An epic lists its tasks in "task show"; the list is never stored',
		],
		agent: 'safe',
	},
	{
		name: 'unset',
		usage: UNSET_USAGE,
		description: 'Remove a field you added, the parent or the type (status and description are required)',
		args: [PROJECT_OPT, ID, {name: 'field', description: 'The field name'}],
		agent: 'safe',
	},
	{
		name: 'status',
		usage: STATUS_USAGE,
		description: "Show the status of a task, or set it to one of the project's statuses",
		args: [PROJECT_OPT, ID, {name: 'status', description: 'The new status'}],
		agent: 'safe',
	},
	{name: 'statuses', usage: STATUSES_USAGE, description: 'The statuses a task of the project may have', args: [PROJECT], agent: 'safe'},
	{
		name: 'set-statuses',
		usage: SET_STATUSES_USAGE,
		description: "Set the project's own list of statuses, in order",
		args: [PROJECT, {name: 'status', description: 'A status; a new task gets the first'}],
		notes: [`Default: ${DEFAULT_STATUSES.join(', ')}; ${ARCHIVED_STATUS} is always allowed`],
		agent: 'confirm',
	},
	{
		name: 'delete',
		aliases: ['rm'],
		usage: DELETE_USAGE,
		description: 'Delete a task file',
		args: [PROJECT_OPT, ID],
		notes: ['An epic with tasks is refused; unset their parent first'],
		agent: 'confirm',
	},
	{
		name: 'search',
		usage: SEARCH_USAGE,
		description: 'Find tasks in every project (archived too) by id, name or text',
		args: [{name: 'query', description: 'An id, words, or a phrase (an argument with spaces, e.g. "two words")'}],
		options: [
			{name: '--project', value: '<project>', description: 'Put the tasks of this project first'},
			{name: '--status', value: '<status>', description: 'Only tasks with this status'},
			{name: '--limit', value: '<n>', description: `At most this many results (default ${SEARCH_LIMIT}, up to ${SEARCH_LIMIT_MAX})`},
		],
		notes: [
			'By id: web/TASK-1, TASK-1 or 1',
			'Words match the name and text; word forms and typos count less; a quoted argument with spaces is a phrase that must appear (a single required word: \'"login"\')',
			'Shows the matching lines (L<n>)',
		],
		agent: 'safe',
	},
];

export const NOTES = [
	'Every task has an id (unique in its project), a status and a description',
	'The file starts with its properties ("key: value" lines between "---" lines, as in Obsidian)',
	'The description is the Markdown after them',
	'A task with "type: epic" is an epic; its tasks name it in "parent"',
	'Tasks are created and changed only in isolated projects ("project isolate <name>")',
	'A task is named <project> <id>, <project>/<id>, or just <id> when exactly one project is isolated; a project name wins over an id',
];
