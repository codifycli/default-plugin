# Templates

The official Codify templates. `templates/<profile>/<name>/` is published as `@<profile>/<name>`:

- `codify/`: Codify's own templates (`@codify/nodejs`).
- `github-projects/`: setups of popular open source projects: clone the project, install what it needs, build and run
  it (`@github-projects/openclaw`).

Each folder is one template:

| File | What it is |
|---|---|
| `codify.jsonc` | The config. The header comment is the long description on the dashboard, and `// ### Title` comments split it into sections. |
| `template.json` | The template page: `displayName`, `description` (one sentence, under 160 characters), `version`, `category`, `tags`, `changelog`, the dashboard `documentId` and, only when the systems worked out from the config are wrong, `os`. |
| `README.md` | Optional. The README on the template page. |

## Changing a template

1. Edit the files.
2. Raise `version` in `template.json` and say what changed for the user in `changelog`. The sync won't publish a
   change under a version that is already published.
3. Run `npx vitest run src/templates.test.ts`.
4. Open a pull request. The Sync templates workflow checks the templates you changed. When the pull request is
   merged they are published right away, or, if it also changes resources (`src/`), by the production deploy that
   releases those resources.

To add a template, create a folder with a `codify.jsonc` and a `template.json` (no `documentId`). The first sync
creates its dashboard document and prints the id: add it to `template.json`.

The rules for writing templates (questions, recommended answers, notices, aliases) are in the `create-template` skill
(`.claude/skills/create-template/SKILL.md`).

## Syncing by hand

```bash
npm run templates:sync -- --dry-run          # check every template, change nothing
npm run templates:sync -- nodejs github      # publish only these
```

It needs `TEMPLATE_SYNC_API_KEY` in `.env` (written by `codify-infrastructure/scripts/deploy-secrets/local.mjs`). Or
use Actions > Sync templates > Run workflow, with the template names and an optional dry run.

The repository wins: the sync writes `codify.jsonc` into each template's dashboard document, so edits made there are
overwritten. Deleting a folder doesn't unpublish its template.
