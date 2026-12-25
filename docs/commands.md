# Commands in full

The short table is in the [README](../README.md#commands).

## Rules for all commands

- **Isolation:** writing works only in a project isolated with `project isolate`. A yena run from the claude chat's Bash never sees the work session (the sandbox hides it), so its refusal says so.
- **Case:** ids and field names are matched case-insensitively.
- **Writes:** a file is changed by writing next to it and renaming over it, never through a symlink; files over 256 KiB are refused.
- **Which task:** `<project> <id>`, `<project>/<id>` or, with exactly one isolated project, `<id>`.
  - A project name wins over an id: a word with a `-` and a digit is taken for an id only when no project has that name.
  - With none or several isolated, a bare id is a usage error naming the right form.

## `task list [project] [--all]`

Lists the tasks of one project. Without a project: those of the isolated projects, or of every project with tasks when none is isolated, each under its name.

- **A row** has the id (no project prefix), the status (`-` when there is none) and the name. No description and no path; `show`, `search` and `new` give the path.
- **Archived tasks** are shown only with `--all`. Otherwise the list ends with `N archived hidden (task list <project> --all)`, or `No open tasks in <dir>; …` when nothing else is left. A hidden archived task counts in the hidden total.
- **An epic's** id is preceded by `[epic] `, and its shown tasks follow it, indented by two spaces.
- **Flags after the name:** a task whose parent is missing or not an epic stays at the top level with `(parent <id> missing)` or `(parent <id> is not an epic)`. A shown task of a hidden (archived) epic gets `(epic <id> is archived)`.

## `task new`

```
task new [<project>] [--id <id>] [--name <name>] [--status <status>] [--type task|epic] [--parent <epic-id>] [<description…>]
```

**With a description** (the rest of the line; `--` ends the options) it creates the task and prints its path. An existing file is never overwritten.

| Option | Without it |
|---|---|
| `--id` | The next `TASK-<n>` of that project |
| `--name`: one word, or a name with spaces in double quotes (`--name "Fix login bug"`) | The first latin words of the description (up to 6 words, 50 characters), or `task` |
| `--status` | The first status of the project's list |
| `--type epic` makes an epic | A task |
| `--parent <epic-id>` puts the task under an epic of the same project; refused for an epic, a missing task or one that is not an epic | No parent |

**Without a description,** in the app, it opens the form; the options fill it in. With no project it takes the isolated one, or asks which when several are isolated. From a terminal or an assistant run a description is required.

## `task show [project] <id>`

Prints the label and name, the path, every property, `Missing: …` when the status or the description is absent, then the description.

- **An epic** adds `Tasks (N):` with one line per task (label, status, name) and `By status: todo 2, done 1` (in the project's order), or `Tasks: none (…)`.
- **A task with a parent** adds `Parent: <label>  <name>`, or `Parent <id> is missing` / `Parent <label> is not an epic` with how to fix it.
- **Hand edits are flagged:** an epic with a parent, a type other than task or epic, a task that others name as parent but is not an epic.

## Changing a task

| Command | Details |
|---|---|
| `task edit [project] <id>` | Opens the form, in the app only; assistants use `set`/`unset` |
| `task set [project] <id> <field> <value…>` | Sets `status`, an extra property (added when missing) or `description` (replaces the whole body with one line). Prints `web/TASK-1: Priority = high`, with `(added)` or `(unchanged)` |
| `… type epic\|task` | Adds or removes the `type: epic` line. An epic with tasks cannot become a task; a task with a parent cannot become an epic |
| `… parent <epic-id>` | Puts a task under an epic of the same project; refused for an epic |
| `task unset [project] <id> <field>` | Removes an extra property, the parent or the type (refused for an epic with tasks). Status and description are refused |
| `task status [project] <id> [<status>]` | Prints the status (`web/TASK-2: in-progress`, with `(not a status of web (…))` when the list lacks it), or sets it (`todo -> in-progress`). A task without a status gets one as the last property; a file without properties gets them at the top |
| `task delete [project] <id>` (`rm`) | Deletes the task file. An epic with tasks is refused (the message names them) until their parent is unset |

## Statuses of a project

- `task statuses <project>` prints them, `archived` last, and where they come from (its `statuses.md`, or the default).
- `task set-statuses <project> <status…>` sets the project's own list, in order (isolated projects only). It prints the list before and after, and the tasks whose status is outside the new one.

## `task search`

```
task search [--project <p>] [--status <s>] [--limit <n>] <id | words | "phrase">…
```

It serves both a lookup (an id, a name, a phrase) and the search for similar past tasks before planning. It prints the best `--limit` (default 10, at most 50): label, name, `[status]`, score, path, the first line under a `Conclusion` heading (else the first text line of the description), then up to two other body lines with the most matches as `L<n>: …` (the file line number, for a read at that line).

### What a query part matches

| Part | Matches | Score |
|---|---|---|
| Id or label | An exact id (`TECH-12`, a token with a `-` and a digit) or label (`web/TECH-12`) | 100, so it comes first |
| Bare number (`12`) | The number at the end of an id; it also counts as a word of the text | 30 |
| Word | In the id and name | 3 |
| | In headings | 2 |
| | In the whole file | 1 |
| Phrase, `"two words"` | Must appear in the name or text (case and runs of spaces ignored), else the task is left out | 6 in the name, 3 in the text |
| A query of plain words found as a whole | | 4 in the name, 2 in the text |

- **Words** are each counted up to 3 times. Forms of a word match by prefix (4+ letters) at ½, typos at ⅓ (edit distance 1 from 5 letters, 2 when both words have 8+; swapped neighbours count as one).
- **An id or label that names no task** adds nothing (no fallback to its words). Tokens such as `oauth2` are words.
- **A single word as a phrase** is written `'"login"'` (the quotes must reach the query).
- **The score** is scaled by the share of query parts found; tasks of `--project` get ×1.5; hits under a fifth of the best score are dropped.
- `--status` searches only tasks with that status. `--` ends the options.

## How output looks

Output is styled through core kit's `printStyled` blocks; an assistant and a terminal run get the plain form, no escapes.

- **`list`** is a table with the head `Task|Status|Name|` (the empty column holds the flags). `[epic]` is accent and bold, flags are `warn`.
- **A status** is `ok` when it is the project's last allowed one, muted for `archived`, `-` and `?`, plain for the first, `warn` for the rest.
- **`show`** prints the title with a rule, the fields as a head-less table (plain form `key:  value`), warnings in `warn`, an epic's tasks as a table and the description as a text block. Tabs in descriptions render as 4 spaces.
- **Confirmations** are styled with the same plain wording. `search` output is not styled; `new` with a description prints just the path.
