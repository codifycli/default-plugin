Sets up [OpenClaw](https://github.com/openclaw/openclaw).

**Choose a mode:**
- **cli**: installs Node LTS and the latest OpenClaw release with its official installer (onboarding skipped).
- **source**: clones the repo, runs `pnpm install`, `pnpm build` and `pnpm ui:build`. The build takes a while.

**After applying:** run `openclaw onboard --install-daemon` (or `pnpm openclaw onboard` from source) to pick a model provider, then `openclaw dashboard`.

Looking for a preconfigured assistant instead? See `@codify/openclaw-personal-assistant` and `@codify/openclaw-coding-automation`.
