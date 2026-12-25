# The task file

Names, properties, epics and statuses. Back to the [README](../README.md).

A task file is Markdown with properties at the top, as Obsidian writes them; the description is the Markdown after them:

```
---
name: Fix login bug
project: web
created: 2026-10-27
status: todo
Priority: high
---

The login page fails after logout.
```

## Name and id

The file is `<id>_<kebab-name>.md`.

- **`<id>`:** letters, digits and `-` (no `_`), up to 32 characters, unique in its project (case-insensitive).
- **The name** is free text (one line, up to 80 characters, spaces allowed), kept in the `name` property. `list`, `show` and `search` print it; a file without one falls back to its file name.
- **`<kebab-name>`** is the name in kebab-case: its first latin words (up to 6 words, 50 characters), else those of the description, else `task`.

## Properties

| Property | Rules |
|---|---|
| `project`, `created` | Written by `task new`; cannot be changed |
| `name` | Goes with the file name; cannot be changed either |
| `status` | One of the project's [statuses](#statuses). An `archived` task is left out of `task list` (shown with `--all`); `task search` still finds it |
| `type`, `parent` | Optional; they make [epics](#epics) |
| Anything else | Extra properties, added by the user or a model, see below |

**The description** (required) is the body. It is one line when set by `task new`, `task set` or the form, and any Markdown when the file is edited. Agents add sections such as `## Plan` or `### Conclusion` there when they have something to write; nothing is pre-filled.

**Extra properties:**

- The key starts with a letter and holds letters, digits and `-` (up to 32, e.g. `Priority`, `Due-date`), once per task (case-insensitive). The value is one line.
- It is not a built-in one: `project`, `created`, `status`, `type`, `parent`, `description`, `id`, `name`.

**Reading and writing:**

- Keys are matched case-insensitively, so older files with `Status:` keep working.
- Values YAML would read otherwise (`a: b`, `#tag`, `yes`, …) are written in double quotes.
- Properties written elsewhere that the module does not edit (lists such as `tags:` with `- a` lines, keys with spaces) are shown by `show` (lists joined with `, `) and left untouched by the form. `task set` on such a key replaces it with one line.

## Epics

A task with `type: epic` groups the tasks whose `parent` is its id.

- **One level only:** an epic has no parent, and a parent is always an epic of the same project, named by its bare id (`parent: E-1`, written in the case of its file name).
- **Only `type: epic` is ever written;** a task has no `type` line. A hand-written `type: task` reads the same; other values are flagged by `show`.
- The list of an epic's tasks is computed from the `parent` lines and never stored.

## Statuses

Each project has its own list, kept in `tasks/statuses.md` of its docs (the name has no `_`, so it is never taken for a task). A project without the file uses the default `todo`, `in-progress`, `done`. `archived` is allowed in every project, listed or not.

```
# Task statuses of web

One per list item, in order; a new task gets the first. archived is always allowed.

- todo
- in-progress
- review
- done
```

- **A status** is one kebab-case word up to 32 characters. A list holds at most 20, without repeats, and at least one besides `archived`.
- **Changing the list:** `task set-statuses` writes the file, or edit it by hand. Every list item (`- `, `* ` or `+ `) is a status; headings and other lines are notes.
- **A broken file** (an item that is not a status, no items) is an error that names the file, never a silent fall back to the default.

The list is enforced for the user and the assistant alike:

- `task new --status`, `task set … status`, `task status` and the form refuse any other status and name the allowed ones.
- A new task without `--status` gets the first status of the list that is not `archived`.
- **A task whose status is not (or no longer) in the list keeps it.** `task status` and `task show` flag it, the form saves it unchanged, and `task set-statuses` lists such tasks after changing the list. `task search --status` takes any status, so old ones are still found.
