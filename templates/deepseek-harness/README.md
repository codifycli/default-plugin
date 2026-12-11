Sets up [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) from source.

**What it does:** installs Node LTS (via nvm) and pnpm, clones the repo, runs `pnpm install --frozen-lockfile` and `pnpm run build:artifacts`.

**After applying:** `cd` into the project and run `pnpm dsh web`, then open the tokenized `http://127.0.0.1:3080` link it prints and add your DeepSeek API key.

The project is a developer preview, so expect breaking changes upstream. Tested on a clean Ubuntu 24.04 machine.
