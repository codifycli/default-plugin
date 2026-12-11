Sets up a development checkout of [Hermes Agent](https://github.com/NousResearch/hermes-agent) by Nous Research.

**What it does:** installs git-lfs, clones the repo, runs the repo's own `setup-hermes.sh --runtime-only` (which installs the pinned Python 3.14, Node, pnpm, ripgrep and FFmpeg), then installs the JS workspaces with that pnpm.

**After applying:** `cd` into the project, run `source ./activate` (in every new shell), then `hermes setup` and `hermes`.

Tested on a clean Ubuntu 24.04 machine.
