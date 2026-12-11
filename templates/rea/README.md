Sets up [REA](https://github.com/morluto/rea), the reverse-engineering toolkit for coding agents.

**Choose a mode:**
- **cli**: installs Node LTS (via nvm) and the `rea` / `rea-agents` command from npm.
- **source**: clones the repo, installs the Node version pinned in its `.nvmrc`, runs `npm ci` and builds it.

**After applying**, run `rea-agents setup` to connect REA to Claude Code, Cursor, Codex and other agents, then restart your agent.

Tested on a clean Ubuntu 24.04 machine in both modes.
