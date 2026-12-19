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
| `test.json` | Optional. How the Test templates workflow applies and checks the template (see [Testing](#testing)). Not published. |

## Changing a template

1. Edit the files.
2. Raise `version` in `template.json` and say what changed for the user in `changelog`. The sync won't publish a
   change under a version that is already published.
3. Run `npx vitest run src/templates.test.ts src/template-tests.test.ts`.
4. Open a pull request. The Sync templates workflow checks the templates you changed. When the pull request is
   merged they are published right away, or, if it also changes resources (`src/`), by the production deploy that
   releases those resources.

To add a template, create a folder with a `codify.jsonc` and a `template.json` (no `documentId`). The first sync
creates its dashboard document and prints the id: add it to `template.json`.

The rules for writing templates (questions, recommended answers, notices, aliases) are in the `create-template` skill
(`.claude/skills/create-template/SKILL.md`).

## Testing

A template with a `test.json` is applied on clean GitHub runners by the Test templates workflow
(`.github/workflows/test-templates.yaml`): every night, on pull requests that change it, and by hand (Actions > Test
templates > Run workflow). It uses the plugin built from the branch, so new resources can be tested before they're
deployed. A run passes when the apply succeeds, a second plan has nothing left to change, the checks succeed and the project
answers on its URL.

```json
{
  "os": ["linux", "macOS"],
  "variables": { "projectDirectory": "~/projects/langfuse", "editor": "None" },
  "skip": { "macOS": ["docker", "action.langfuse-services-macos"] },
  "check": { "all": "cd ~/projects/langfuse && pnpm --version" },
  "serve": {
    "command": "cd ~/projects/langfuse && pnpm run dev",
    "url": "http://localhost:3000/api/public/health",
    "os": ["linux"],
    "timeoutMinutes": 20
  },
  "timeoutMinutes": 120
}
```

- `variables`: an answer for every variable of the template. Nothing can be asked during the run.
- `skip`: blocks to leave out on a system, by id (`type` or `type.name`). GitHub's macOS runners can't run Docker, so
  templates leave their Docker blocks out there: macOS then checks what gets installed and Linux that the project runs.
- `check`: shell commands run after the apply (`all`, then the system's own) in the shell a new terminal opens.
- `serve`: starts the project the way its README says and waits until the URL answers (a health endpoint). It prints
  the last lines of the project's output every minute and fails as soon as the command exits.

`npx tsx scripts/test-template.ts github-projects/langfuse --dry-run` prints the config and commands a run would use.
Without `--dry-run` it really installs everything, so only run it on a throwaway machine.

## Syncing by hand

```bash
npm run templates:sync -- --dry-run          # check every template, change nothing
npm run templates:sync -- nodejs github      # publish only these
```

It needs `TEMPLATE_SYNC_API_KEY` in `.env` (written by `codify-infrastructure/scripts/deploy-secrets/local.mjs`). Or
use Actions > Sync templates > Run workflow, with the template names and an optional dry run.

The repository wins: the sync writes `codify.jsonc` into each template's dashboard document, so edits made there are
overwritten. Deleting a folder doesn't unpublish its template.
