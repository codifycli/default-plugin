# cloudflare-worker

[Cloudflare Workers](https://developers.cloudflare.com/workers/) is a platform for hosting websites and apps on Cloudflare's network. Every project gets a free `workers.dev` address, so you can publish something without buying a domain or setting up a server.

Deploy a project to Workers with [Wrangler](https://codifycli.com/resources/wrangler). Use this resource to get a site online as part of setting it up. Part of the [Cloudflare Workers group](https://codifycli.com/resources/groups/cloudflare).

## How it works

If no Worker named `workerName` exists in your account, the Worker is deployed. After that, the resource is considered applied and you can continue to deploy changes to the Worker using `wrangler deploy`. If you want to build and deploy the Worker on every apply, set `redeploy` to `true`.

At the end of the apply, the summary includes the Worker's address (`https://<workerName>.<your-subdomain>.workers.dev`) based on what wrangler printed.

If your Cloudflare account's email address has not yet been verified, Cloudflare will not deploy for the account. When Cloudflare refuses for this reason, Codify pauses the apply and prompts you saying it is waiting for you to click the link in the email Cloudflare sent you when you signed up. After you press a key, it will deploy again, and if Cloudflare still refuses, you will be prompted again.

Codify builds the project in `directory` before deploying. By default, it runs the `build` script in `package.json` with the package manager pointed to by the lockfile. Use `buildCommand` to run a different command, or `""` to skip the build. If the project has a Wrangler config file, it is deployed with it. For a plain static site without a Wrangler config file, just provide `assets`, the folder to upload:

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

If `directory` does not exist yet, set `framework` to scaffold a new project in `directory` with `create-cloudflare` (Astro, Next.js, React, SvelteKit, Hono and others, or `static` for plain HTML) and deploy it:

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

Because Next.js apps run code on the server, uploading the build output is not enough. If `directory` contains a Next.js app without a Wrangler config, Codify configures it using [OpenNext](https://opennext.js.org/cloudflare), the adapter that turns a Next.js build into a Worker, and then deploys it:

1. `npx @opennextjs/cloudflare migrate` installs `@opennextjs/cloudflare` and `wrangler`, and adds `wrangler.jsonc`, `open-next.config.ts` and deploy scripts to `package.json`. Codify then renames the Worker in `wrangler.jsonc` to `workerName`.
2. `opennextjs-cloudflare build` builds the app (or your `buildCommand`).
3. `opennextjs-cloudflare deploy` uploads it.

For pnpm projects, Codify first installs `@opennextjs/cloudflare` with `--allow-build=esbuild --allow-build=workerd`. Since pnpm 10, the install scripts of packages are only run if you approved them, and since pnpm 11, the install fails if you don't approve them. pnpm stores the approval in `pnpm-workspace.yaml`.

If an app is already set up for OpenNext (it has a Wrangler config and `@opennextjs/cloudflare` or `open-next.config.ts`, either set up by hand or from a previous apply), Codify skips the migration and goes to steps 2 and 3. Codify sets the Worker's `name` in `wrangler.jsonc` to `workerName` since `opennextjs-cloudflare deploy` uses the name from the Wrangler config.

Codify disables `cacheComponents` and `partialPrefetching` in `next.config` before building if they are enabled. Both are enabled by default for new apps created with create-next-app 16.5, and OpenNext does not yet support Cache Components on Workers. The build deploys fine, but every page returns a 500 because the request hangs. Codify logs when it changes the file.

The migration changes files in your project, so commit or review them afterwards. Later deploys will run `npm run deploy`, a script added by OpenNext.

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

Workers do not need to serve a website. Use one of the TypeScript starters without a framework for a backend:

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
