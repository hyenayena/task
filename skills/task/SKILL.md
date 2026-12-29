---
name: task
description: Keep a project's work in task files - create, find, update and group tasks (epics, statuses, extra fields) with the task console command. Use before planning work in a project (search similar past tasks), when the user mentions a task or its id, and when work ends and its outcome should be recorded.
commands: task
---

# Tasks

A task is a Markdown file in its project's docs (`…/md/projects/<project>/tasks/<id>_<name>.md`): properties at the top,
the description below. Use the `task` console command (console tool `mcp__yena__run_command`).
Reading works everywhere; writing only in a project isolated with `project isolate`.

## Around a piece of work
1. **Search first**: `task search <words>` looks in every project, archived tasks too, and shows the conclusion of each
   hit. Read the best ones for approaches and pitfalls. `"two words"` is a phrase that must appear; an id (`web/TASK-1`,
   `TASK-1` or `1`) finds that task. `--project <p>` puts its tasks first, `--status <s>`, `--limit <n>` (10, at most 50).
2. **Create**: `task new <project> --name "Fix login bug" The login page fails after logout.` prints the file's path.
   Options go before the description; without `--id` it gets the next `TASK-<n>`. You always need a description.
3. **Work**: `task status <project> <id> in-progress`. Longer notes (`## Plan`) go into the file itself with Edit.
4. **Finish**: write what was done and learned under `## Conclusion` in the file (the search shows its first line), set
   the final status, and only then run `project finish`: after it the task files are read-only.

## Commands
- `task list [project] [--all]`: without a project, the isolated ones; `--all` adds the archived. `task show <project> <id>`.
- `task set <project> <id> <field> <value…>`: any field on one line, such as `Priority high`; `task unset … <field>` removes it.
  Setting `description` replaces the whole body with one line, so edit the file when the body is longer.
- `task statuses <project>` lists the statuses it allows; any other is refused. `archived` is always allowed and hides a task.
- An id alone is enough when exactly one project is isolated.
- `task delete` and `task set-statuses` ask the user: the list of statuses is theirs, change it only when they want to.
- `task edit` is a form for the user; use `set`, `unset` or the file.

## Epics
`task new <project> --type epic …` groups tasks; `--parent <epic-id>` (or `task set … parent <epic-id>`) puts a task under
it. One level, same project. `task show` on an epic lists its tasks; do not write that list into the file.

`project`, `created`, `name` and the file name do not change after creation.
