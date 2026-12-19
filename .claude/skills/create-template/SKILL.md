---
name: create-template
description: Write, rework or publish a Codify template (a codify.jsonc setup published as @profile/name). Use when asked to create a new template, add options or questions to a template, change a template's description or long description (readme), or publish one. The official templates (@codify and @github-projects) live in templates/<profile>/<name>/ of this repository and are published by the Sync templates workflow.
---

# Creating Codify templates

A template is a Codify config with `variable` blocks (questions). The official templates live in this repository,
one folder each in `templates/<profile>/<name>/` (see `templates/README.md`), and are published by the Sync templates
workflow as `@<profile>/<name>`. A setup of a popular open source project (clone it, install what it needs, build and
run it: openclaw, freecodecamp) goes in `github-projects`; everything else in `codify`. These rules come from reworking the @codify templates. Follow them for every new
template and every change to an existing one.

## Purpose and scope

1. **Install as little as possible.** Only what the template's purpose needs. Leave out adjacent tools (ripgrep, jq,
   httpie for a Node setup) unless the template is about them. People want clean systems.
2. **Optional extras are always a question.** Git, an editor, an AI agent, a browser and shell aliases are never
   forced on the user.
3. **One template, one job.** Single-purpose templates (supabase-self-hosted, macos-fast-dock) don't need the
   category questions. Templates that set up a development environment do.
4. **No secrets or credentials.** Templates are public: no `${{ secrets.* }}` or `${{ vars.* }}`. Logins happen in
   the browser (wrangler-auth, the GitHub CLI's web login).
5. **Never edit `@codify/kevins-preferred-macos-setup`** unless the user asks for it by name.

## Questions (variables)

6. **Ask about general categories, like `@codify/coding-starter`:** set up Git and GitHub? which languages, which
   editor, which AI coding agent, which browser? add shell aliases? Plus anything specific to the template (Android,
   an example repo, cloning the user's own project).
7. **Extras are off by default; the template's own choices have a recommended default.**
   - Git and GitHub, the code editor, the web browser and shell aliases are extras: no "(recommended)", default
     `false` or `"None"`, and the description says when to pick one ("Pick one if you don't have an editor yet").
   - The AI coding agent is the exception: `"Claude Code (recommended)"` is the default.
   - Choices that are the template's purpose (languages, package manager, where to deploy) put "(recommended)" in the
     option text (enum) or label (boolean) and make it the default: `"Cloudflare (recommended)"`.
   - `when` conditions and notices must use the exact option text, "(recommended)" included.
8. **Every choice can be skipped.** Enums include `"None"`, booleans can be answered no.
9. **Descriptions help people choose.** Say what each option is and how it differs ("Cursor is VS Code with AI
   built in", "a large download"), and when to pick None.
10. **Use the standard options** so templates stay consistent:
    - Editor: `VS Code`, `Cursor`, the matching JetBrains IDE (WebStorm, PyCharm, GoLand...), `None` (default)
    - AI agent: `Claude Code (recommended)` (default), `Codex`, `None`
    - Browser: `Google Chrome`, `Firefox`, `Brave`, `None` (default)
11. **Follow-up questions use `when`** so they only appear when the earlier answer needs them (a repo URL after "Clone
    an existing project?").
12. **Folders and files are `"valueType": "directory"` or `"file"`** (a project folder, a key or settings file): the
    CLI and the dashboard suggest the folders (or files and folders) under what's typed. They behave like `text`
    everywhere else, so a default like `"~/projects/${{ projectName }}"` still works.

## Composing templates

13. **Reuse shared templates instead of copying their resources:**
    - `@codify/git`: Git with the user's name and email, optional Git aliases. Use it when the template only needs Git
    - `@codify/github`: includes `@codify/git`, then GitHub CLI login, SSH key upload, optional repo clone
    - `@codify/browser`: it still names Chrome `"Google Chrome (recommended)"`, so include it twice: with
      `"variables": { "browser": "Google Chrome (recommended)" }` when `"browser": "Google Chrome"`, and with
      `"variables": { "browser": "${{ browser }}" }` when `"browser": ["Firefox", "Brave"]`
    - `@codify/android-setup`, `@codify/nodejs` and others where they fit
14. **Never pass a value from a question that may have been skipped** (gated off by `when`) into an included
    template: the CLI fails to resolve it. Pass a literal (`"variables": { "cloneRepo": false }`) or a variable that
    is always asked (`browser`).
15. **Only pass variables the included template declares**, or the apply fails with "The template has no variable ...".
16. **Gate an included template on its question** (`"when": { "setUpGit": true }`). A skipped template's questions
    aren't asked.
17. **Single-instance resources** (homebrew, snap, apt, npm, aliases, vscode, cursor) can appear more than once only
    when their `when`/`os` conditions never apply together. Same-type blocks coming from included templates are
    merged. The MCP validator ignores `when` and reports these as duplicates: validate those templates locally (see
    Workflow).

## Resources over actions

18. **Use `action` rarely.** If a template needs something no resource does, open a PR on
    `codifycli/default-plugin` that adds or extends a resource, so it is secure and tested (example: the
    `cloudflare-worker` Worker starters for `@codify/cloudflare-worker`), in the same pull request as the template:
    the deploy releases both.
19. **When an action can't be avoided**, give it a `condition` so it runs once, put it behind a question, and explain
    it in a `//` comment. The template page lists it under "scripts".
20. **Install a cloned project's dependencies with `project-install`**, never an action. It picks the package manager
    from the lockfile.
21. **Use version keywords** (`lts`, `latest`) instead of pinned versions, which go stale.

## OS handling

22. **Mark OS-specific blocks with `os`** (`"macOS"`, `"linux"`) and `distro` for apt (`"debian-based"`). On Linux,
    templates that build native code install `curl` and `build-essential` with apt; macOS gets build tools with the
    Xcode Command Line Tools.
23. **The published OS list is worked out automatically.** `os`-filtered blocks don't narrow it. A macOS-only or
    Linux-only resource without a filter does. When every block is filtered, the template gets the union. A
    macOS-only template adds a `stage: "plan"` warning notice for Linux (see ios-development).

## Notices

24. **End with a success notice**: where things were installed and the exact command to get started. One per variant,
    each with `when`. A little wit is fine.
25. **A "Start Claude Code" / "Start Codex" notice** per AI agent option, gated on the agent question.
26. **Use `"stage": "plan"` notices** for warnings before the apply: large downloads, browser logins, Apple ID
    prompts, OS limits.
27. **Notice text must read well whatever was picked.** No "Claude Code (recommended) is installed".

## Aliases

28. **Short aliases for the stack** (`pd` for pnpm dev, `gor` for go run ., `wd` for wrangler dev), in an `aliases`
    block behind `"Add shell aliases?"` (default `false`). Describe them in the question's description.
29. **Check aliases for clashes** with `@codify/git`'s Git aliases (gs, ga, gc, gp, gl, gco, gb) and with real
    commands: Go's `gl` became `glint`, iOS's `pi` (the Pi agent's command) became `podi`.

## Descriptions and docs

30. **The short description (publish `description`, under 160 characters) says what the template does for the user**,
    not what it installs: "Get a Mac ready to build iPhone and iPad apps and test them on a simulator", not "Xcode,
    SwiftLint, CocoaPods...". The resource list is shown elsewhere.
31. **The long description is the template's `README.md`** (`templates/<profile>/<name>/README.md`, the template page's
    overview). The header comment at the top of the config is only a fallback when there is no README. Write it as in
    [Long description](#long-description) below.
32. **Section the config with `// ### Title` comments** (Questions, Git and GitHub, Languages, Code editor, Next
    steps). The dashboard renders comments as Markdown.
33. **Write like a person** (use the humanizer skill): no em or en dashes, no marketing words, no "not X but Y".
    Check every claim against the resource schemas.

## Workflow

34. **Research before writing.** `search_templates` for templates to include, `search_resources` with every query
    at once, then one `get_resource_schema` call with every type. Never guess parameter names.
35. **Validate.** Run `validate_codify_config` on the full config. When it can't check the template (single-instance
    blocks gated by `when`, or plugin features not in production yet), build the plugin (`npm run build`) and
    validate against `dist/schemas.json` with ajv, matching each block's `type` to its schema. Pattern and enum
    failures on `${{ }}` placeholders are expected.
36. **Publish.** This repository is the source of truth for the `@codify` and `@github-projects` templates: never publish them with
    `update_document` / `publish_template`, the next sync overwrites the dashboard document.
    1. Edit `templates/<profile>/<name>/codify.jsonc` and `README.md` (a new template: a new folder with `codify.jsonc`,
       `template.json` and `README.md`, and a new `documentId` in `template.json` from `node -p "crypto.randomUUID()"`:
       the first sync creates the dashboard document with it).
    2. In `template.json`, raise `version` (minor for new options or content, patch for wording) and write the
       `changelog`. Keep the display name, short description, category (from `list_template_categories`) and tags
       there: the sync publishes exactly what the files say, so a field left out is removed from the page. Set `os`
       only when the systems worked out from the config are wrong.
    3. Add a `test.json` for `@github-projects` templates (and any template that sets up a project): an answer for
       every variable, `skip.macOS` for Docker blocks (GitHub's macOS runners have no Docker), `check` commands for the
       installed tools and a `serve` that starts the project and waits for a URL, like a health endpoint (see
       `templates/README.md`, Testing). Pull requests run the Test
       templates workflow on it; don't merge until it passes.
    4. Run `npx vitest run src/templates.test.ts src/template-tests.test.ts`, then open a pull request: the Sync templates workflow checks the
       changed templates (dry run). A pull request that only changes templates publishes them when it is merged. One
       that also adds or changes resources (`src/`) publishes them with the production deploy that releases those
       resources, so put new resources and the templates that use them in the same pull request.
    Other publishers' templates are still published from dashboard documents with the Codify_Documents MCP server
    (`update_document`, `list_my_templates` for the next version, then `publish_template` with the category, the tags
    and the readme).
37. **A template that needs new plugin changes goes in the same pull request as those changes.** The production
    deploy publishes it after the registry has the new resources; never publish it by hand before that.
38. **Changelogs say what changed for the user** ("The font is now optional", "Clearer description").

## Long description

The long description is how people decide to trust a template. It explains every step, so someone without Codify
could do the same by hand and check what the template will change.

39. **The intro follows the template's job, most important first, like a news story.**
    - **Goal templates** get something done (a website online, a server launched, an app running: basic-website,
      cloudflare-site, ec2-box, n8n, uptime-kuma). Open with the outcome and what the template handles for you, then
      the most useful detail (free hosting, what it costs), then the options and extras. Don't teach the technology
      in the intro: explain a tool only in the step that needs it.
      Example (basic-website): "Get your own website running and online in one go. This template installs everything
      your site needs to run on your computer, sets it up from a pre-made starter, and can put it online for free."
    - **Technology templates** set up a language or tool (Python, Node.js, Go, C++, Rails). Open by explaining the
      technology to someone who has never used it (rule 40), then what the template installs.
40. **Write for beginners.** Don't assume the reader knows git, SSH, a package manager or a terminal. Explain the main
    tool in a sentence or two (what GitHub is, what an SSH key's public and private halves are), and terms like `~`
    the first time they come up.
41. **Focus on the template's subject.** Leave out background steps the reader doesn't need to trust it (the Xcode
    Command Line Tools, Homebrew being added, `known_hosts`).
42. **Keep it short.** A couple of short intro paragraphs, then the steps. One to three sentences per step.
43. **Structure:**
    - Intro: what the tool is, then one sentence on what the template does and which questions it asks.
    - `### What it does`: a numbered list in apply order. Each step starts with a short bold action ("**Creates the
      key**"), says what changes on the machine (files, settings, accounts) and when it's skipped, then shows the
      command or file contents a person would use to do it by hand. Use the real paths and commands from the
      resource code, with placeholder values (`Ada Lovelace`, `you/my-project`) for answers.
    - Optional steps say so ("if you asked for one").
    - `### Before you apply` only when the user has to do something first.
    - `### Uninstalling`: what `codify uninstall @<profile>/<name>` removes, and what it leaves (cloned projects, keys on
      other services).
44. **Describe the template as it is in `templates/<profile>/<name>/codify.jsonc`**, the source of truth (the seed file in
    `codify-dashboard/scripts/templates/` is out of date).
    Then check every step against the resources' READMEs and code in `src/resources/`: the command, the file it
    writes, what's skipped and what destroy does. Don't describe a step the template doesn't take. If you can't
    confirm a claim, soften it or leave it out.
45. **Show what gets written.** When a step changes a file, show the lines it writes (editor settings, `.env`
    values, an SSH config block), not only the command.
46. **Scripts (`action`) need the most explaining**, since they're what people trust least. Split a long one-line
    command into the commands a person would type and fill in the default answers (`~/supabase-project`).
47. **Name what's risky, plainly.** Installers piped from the internet (`curl ... | sh`), joining the `docker` group
    (as good as admin rights), uninstalling Docker (every container's data goes with it), scripts that can't be
    undone. The Uninstalling section says what to back up first and what stays behind.
48. **Link to included templates** (`https://codifycli.com/templates/<profile>/<name>`) with one sentence on what they
    do, instead of repeating their steps.
49. **Keep minor extras short.** An optional browser or alias step can be one line without a code block, so the
    template's main job stays in focus.
50. **Fix what the check finds.** Bugs found while checking steps against the code (an ssh option in the wrong order)
    are fixed in the same pull request (`codify.jsonc`) and mentioned in the changelog.
51. **Run the humanizer skill on the whole text**, including its shape: no em or en dashes, no "not X but Y", no
    sentence about the document itself ("Each step shows..."), and vary how steps open so they don't all read alike.
    The intro is where these slip in most. Watch for lists of three problems and neat closing lines:
    - "Installing databases directly gets messy: versions pile up, they run in the background all the time, and
      removing them cleanly is a chore." became "You could install PostgreSQL or MySQL directly, but then it runs in
      the background all the time and is hard to remove completely."
    - "One command starts it, and removing it leaves nothing behind." became "...and deleting the container gets rid
      of it." Say the plain fact once instead of a balanced pair.

Example (`@codify/github`, shortened):

````markdown
GitHub is a website where developers store their code and work on it together. Git is the program on your computer
that tracks changes to your code and sends them to GitHub. Before your computer can download or upload code there,
GitHub needs to know it's really you, and it no longer accepts your account password for that.

An SSH key solves this. It comes in two halves. The public key is like a lock: you give it to GitHub, and it's fine
if others see it. The private key is the only key that opens that lock, so it stays on your computer and you never
share it. When you connect, your computer proves it holds the private key and GitHub lets you in.

This template sets up Git, creates an SSH key and adds it to your GitHub account for you. It asks for your name and
email, and can also download one of your projects.

### What it does

3. **Creates the key** in `~/.ssh` (`~` is your home folder). `id_ed25519` is private, `id_ed25519.pub` is public,
   and your email is added as a label. An existing key with that name is kept.
   ```bash
   ssh-keygen -t ed25519 -C "ada@example.com" -f ~/.ssh/id_ed25519 -N ""
   ```

6. **Adds the public key to your GitHub account** with the title "Codify". You'll find it under **Settings › SSH and
   GPG keys**. Skipped if GitHub already has it.
   ```bash
   gh ssh-key add ~/.ssh/id_ed25519.pub --title Codify
   ```

### Uninstalling

`codify uninstall @codify/github` removes the key from your GitHub account and your computer, logs out and removes
the GitHub CLI, clears your Git name and email, and renames `~/.ssh/config` to `~/.ssh/config_deleted_by_codify`. A
downloaded project is never deleted.
````

## Template skeleton

```jsonc
// ### <Display name>
//
// <A short summary of what the template sets up. The page's long description is the readme passed when publishing.>
[
  // ### Questions
  {
    "type": "variable",
    "name": "setUpGit",
    "valueType": "boolean",
    "label": "Set up Git and GitHub?",
    "description": "Sets your name and email on commits, logs in the GitHub CLI and uploads an SSH key to GitHub. Pick it if Git isn't set up yet.",
    "default": false
  },
  {
    "type": "variable",
    "name": "editor",
    "valueType": "enum",
    "label": "Which code editor do you want?",
    "description": "Pick one if you don't have an editor yet. VS Code is free and gets set up for this stack. Cursor is VS Code with AI built in.",
    "options": ["VS Code", "Cursor", "None"],
    "default": "None"
  },
  {
    "type": "variable",
    "name": "aiAgent",
    "valueType": "enum",
    "label": "Which AI coding agent do you want?",
    "options": ["Claude Code (recommended)", "Codex", "None"],
    "default": "Claude Code (recommended)"
  },
  {
    "type": "variable",
    "name": "browser",
    "valueType": "enum",
    "label": "Which web browser do you want?",
    "options": ["Google Chrome", "Firefox", "Brave", "None"],
    "default": "None"
  },
  {
    "type": "variable",
    "name": "shellAliases",
    "valueType": "boolean",
    "label": "Add shell aliases?",
    "default": false
  },

  // ### Git and GitHub (optional)
  { "type": "template", "source": "@codify/github", "variables": { "cloneRepo": false }, "when": { "setUpGit": true } },

  // ### <The tools this template is about>

  // ### Code editor (optional)
  { "type": "vscode", "extensions": [], "when": { "editor": "VS Code" } },
  { "type": "cursor", "extensions": [], "when": { "editor": "Cursor" } },

  // ### AI coding agent (optional)
  { "type": "claude-code", "when": { "aiAgent": "Claude Code (recommended)" } },
  { "type": "codex", "when": { "aiAgent": "Codex" } },

  // ### Web browser (optional)
  { "type": "template", "source": "@codify/browser", "variables": { "browser": "Google Chrome (recommended)" }, "when": { "browser": "Google Chrome" } },
  { "type": "template", "source": "@codify/browser", "variables": { "browser": "${{ browser }}" }, "when": { "browser": ["Firefox", "Brave"] } },

  // ### Shell aliases (optional)
  { "type": "aliases", "aliases": [{ "alias": "ll", "value": "ls -lah" }], "when": { "shellAliases": true } },

  // ### Next steps
  { "type": "notice", "level": "success", "title": "...", "message": "Where it's installed and the command to start." },
  { "type": "notice", "name": "claude-code", "level": "info", "title": "Start Claude Code", "message": "Run `claude` inside your project folder and sign in with your Claude account the first time.", "when": { "aiAgent": "Claude Code (recommended)" } },
  { "type": "notice", "name": "codex", "level": "info", "title": "Start Codex", "message": "Run `codex` inside your project folder and sign in with your ChatGPT account the first time.", "when": { "aiAgent": "Codex" } }
]
```
