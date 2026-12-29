# task

Task files for yena's projects, filled in a form or by commands, so you and an assistant work with them the same way.

Some tasks are routine and come back. Before a new task the assistant looks for similar past tasks and reuses their approaches and pitfalls; after the work it records the outcome in the task file, which is what the next search finds.

| | |
|---|---|
| Category | `dev` |
| Commands | `task` |
| Skill | [skills/task/SKILL.md](skills/task/SKILL.md), how an assistant uses it |
| Depends on | `project` (its docs folders hold the tasks; it says what is isolated), `core` (its kit draws the form) |
| Data | none of its own: the task files live in the md hub |

**More detail**

| Read | When you need |
|---|---|
| [docs/task-file.md](docs/task-file.md) | The file format: names, properties, epics, statuses |
| [docs/commands.md](docs/commands.md) | Every command in full: output, refusals, how search ranks |

## Where tasks live

```
<YENA_DATA>/md/projects/<project>/tasks/<id>_<kebab-name>.md
e.g. /data/md/projects/web/tasks/TECH-12345_create-new-module.md
```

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

## Commands

Writing works only in a project isolated with `project isolate`; reading works everywhere. `help task <subcommand>` gives the generated help with notes on search syntax, statuses and ids.

| Command | Assistant | What it does |
|---|---|---|
| `task list [project] [--all]` | safe | The tasks of a project; `--all` adds the archived ones |
| `task show [project] <id>` | safe | One task: path, properties, description, an epic's tasks |
| `task search [--project <p>] [--status <s>] [--limit <n>] <id \| words \| "phrase">…` | safe | Finds tasks in every project, archived ones too |
| `task new [<project>] [options] [<description…>]` | safe | Creates a task; without a description opens the form |
| `task edit [project] <id>` | deny | Opens the form for an existing task (a form is for the user) |
| `task set [project] <id> <field> <value…>` | safe | Sets a property or the description |
| `task unset [project] <id> <field>` | safe | Removes a property |
| `task status [project] <id> [<status>]` | safe | Prints or sets the status |
| `task statuses <project>` | safe | The project's statuses |
| `task set-statuses <project> <status…>` | confirm | Sets the project's own list (the list is the user's rule for the assistant) |
| `task delete [project] <id>` (`rm`) | confirm | Deletes the task file |

An assistant reaches all of them through the console MCP tools, so it can do everything you do except fill the form.

**Naming a task:** `<project> <id>`, `<project>/<id>` (one word) or, when exactly one project is isolated, just `<id>`. In the table, `[project] <id>` stands for any of these.

## The form

`task new` and `task edit` show core's kit `Form` in the console panel.

- **Fields:** Project and, for a new task, ID (the next `TASK-<n>` filled in) and Name (empty: from the description); then Status, Type (`task` or `epic`), Parent (the id of an epic in the project; empty: none), Description, the extra fields and `+ Add field`.
- **Keys:** ↑/↓ or Tab move between rows, typing edits the field, Enter goes to the next row or presses the chosen button, ←/→ choose a button.

| Button | What it does |
|---|---|
| **Cancel** (or Esc) | Closes the form, nothing is written |
| **Save** | Checks the fields and writes the task. A problem (e.g. an empty description or a taken id) is shown and the form stays. Emptying an extra field removes it |
| **Save and discuss** | Saves, then runs `chat send Let's discuss task <project>/<id> (<path>). …` in the console, which puts the message into the open chat (or starts one). Without the chat module it prints the message to send instead |

A description of several lines is shown read-only (`<first line> (N lines: edit the file)`) and kept as it is.

## Residual risks

- **Search matches words, not meaning:** a similar task described with other words is missed. Typo tolerance can match an unrelated word one letter away (`cache` / `catch`), at a third of the weight.
- **Search limits:** only the first 256 KiB of a file and at most 5000 files are searched. Symlinked files and folders are skipped.
- **The isolation check** is a courtesy for the command; the hard rule for the assistant's own edits is in the claude module.
- **Spaces:** console lines split words on whitespace unless quoted (quotes keep a word's spaces), so a value set by command loses runs of spaces. Values are one line.
- **YAML:** only what the module writes is parsed. Block scalars (`key: |`) and nested maps are kept as they are, but `show` prints only their first line (`|`).

## Code

| File in `src/` | What it holds |
|---|---|
| `index.ts` | The plugin; the docs root and the isolation check come from the project module |
| `commands.ts`, `commands/` | The `task` command; a file each for its larger parts |
| `tasks.ts` | Names, listing, numbering, built-in properties, type and parent, project statuses and their file, template, exclusive create, bounded reads |
| `frontmatter.ts` | Reads and edits the properties and the body; pure |
| `search.ts` | Ranking |
| `ui/task-form.tsx` | The form and the project picker, loaded only when shown |
| `deps/core-ui.ts` | core's kit `Form`, `ListPicker` |
| `deps/project.ts` | project's `docsRootFor`, `isolatedProjects`, `isProjectName` |

Tests: `npm test`.
