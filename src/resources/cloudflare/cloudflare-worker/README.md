# cloudflare-worker

[Cloudflare Workers](https://developers.cloudflare.com/workers/) host websites and apps on Cloudflare's network. The free plan gives every project a `workers.dev` address, so you can put something online without buying a domain or running a server.

This resource deploys a project to Workers with [Wrangler](https://codifycli.com/resources/wrangler). Use it to put a site online as part of setting it up. Part of the [Cloudflare Workers group](https://codifycli.com/resources/groups/cloudflare).

## How it works

The Worker is deployed when no Worker named `workerName` exists in your account. After that the resource counts as applied, and you ship changes with `wrangler deploy` as usual. Set `redeploy` to `true` to build and deploy again on every apply instead.

After a deploy, the summary at the end of the apply lists the Worker's address (`https://<workerName>.<your-subdomain>.workers.dev`), taken from what wrangler printed.

Cloudflare won't deploy for an account whose email address isn't verified yet. When it refuses for that reason, Codify pauses the apply with a prompt saying it's waiting for you to click the link in the email Cloudflare sent when you signed up. Press a key once you have and it deploys again; if Cloudflare still refuses, the prompt comes back.

Before deploying, Codify builds the project in `directory`. By default it runs the `build` script from `package.json` with the package manager the lockfile points to. Set `buildCommand` to run something else, or `""` to skip the build. Projects with a Wrangler config file are deployed with it. A plain static site without one only needs `assets`, the folder to upload:

```json
[
  { "type": "wrangler" },
  { "type": "wrangler-auth" },
  {
    "type": "git-repository",
    "repository": "https://github.com/me/portfolio.git",
    "directory": "~/projects/portfolio"
  },
  {
    "type": "cloudflare-worker",
    "workerName": "portfolio",
    "directory": "~/projects/portfolio",
    "assets": "./dist"
  }
]
```

When `directory` doesn't exist yet, set `framework` to scaffold a new project there with `create-cloudflare` (Astro, Next.js, React, SvelteKit, Hono and others, or `static` for plain HTML) and deploy it:

```json
[
  { "type": "wrangler" },
  { "type": "wrangler-auth" },
  {
    "type": "cloudflare-worker",
    "workerName": "my-blog",
    "directory": "~/projects/my-blog",
    "framework": "astro"
  }
]
```

### Next.js apps

Next.js apps run code on the server, so uploading the build output isn't enough. When `directory` holds a Next.js app without a Wrangler config, Codify sets it up with [OpenNext](https://opennext.js.org/cloudflare), the adapter that turns a Next.js build into a Worker, before deploying:

1. `npx @opennextjs/cloudflare migrate` installs `@opennextjs/cloudflare` and `wrangler`, and adds `wrangler.jsonc`, `open-next.config.ts` and deploy scripts to `package.json`. Codify then renames the Worker in `wrangler.jsonc` to `workerName`.
2. `opennextjs-cloudflare build` builds the app (or your `buildCommand`).
3. `opennextjs-cloudflare deploy` uploads it.

In a pnpm project, Codify first installs `@opennextjs/cloudflare` with `--allow-build=esbuild --allow-build=workerd`. pnpm 10 and newer only run the install scripts of packages you approved, and pnpm 11 and newer fail the install otherwise. pnpm saves the approval in `pnpm-workspace.yaml`.

An app that's already set up for OpenNext (it has a Wrangler config and `@opennextjs/cloudflare` or `open-next.config.ts`, from an earlier apply or set up by hand) skips the migration and goes straight to steps 2 and 3. Codify sets the Worker's `name` in `wrangler.jsonc` to `workerName`, because `opennextjs-cloudflare deploy` takes the name from there.

Before building, Codify turns off `cacheComponents` and `partialPrefetching` in `next.config` when they're on. New apps from create-next-app 16.5 have both on, and OpenNext can't run Cache Components on Workers yet: the build deploys fine, then every page answers 500 because the request hangs. Codify logs it when it changes the file.

The migration changes files in your project, so commit or review them afterwards. Later deploys run `npm run deploy`, the script OpenNext adds.

```json
[
  { "type": "wrangler" },
  { "type": "wrangler-auth" },
  {
    "type": "git-repository",
    "repository": "https://github.com/me/resume.git",
    "directory": "~/projects/resume"
  },
  { "type": "project-install", "directory": "~/projects/resume" },
  {
    "type": "cloudflare-worker",
    "workerName": "my-resume",
    "directory": "~/projects/resume"
  }
]
```

Workers don't have to serve a website. For a backend, pick one of the TypeScript starters without a framework:

| `framework` | What you get |
| --- | --- |
| `worker` | A single `fetch` handler that answers HTTP requests |
| `worker-api` | A REST API built with Hono and chanfana, with OpenAPI docs served at `/` |
| `worker-cron` | A `scheduled` handler run by a Cron Trigger (every minute until you change `triggers.crons` in `wrangler.jsonc`) |
| `worker-durable-object` | A Worker with a Durable Object, which keeps state between requests |
| `worker-workflow` | A Workflow: steps that retry on failure and can run for minutes or days |

```json
[
  { "type": "wrangler" },
  { "type": "wrangler-auth" },
  {
    "type": "cloudflare-worker",
    "workerName": "my-api",
    "directory": "~/projects/my-api",
    "framework": "worker-api"
  }
]
```

The site is served at `https://<workerName>.<your-subdomain>.workers.dev`. A new Cloudflare account picks its `workers.dev` subdomain during the first deploy.

Destroying the resource deletes the Worker from Cloudflare with `wrangler delete`. The project folder stays.

## Notes

- `workerName` may contain lowercase letters, numbers and dashes, up to 63 characters, and can't start or end with a dash.
- If your login can access more than one Cloudflare account, set `accountId`. `wrangler whoami` lists the accounts.
