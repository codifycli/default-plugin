# cloudflare-worker

Deploys a site or app to [Cloudflare Workers](https://developers.cloudflare.com/workers/) on a free `workers.dev` URL. Use it to put a project online as part of setting it up.

## How it works

The Worker is deployed once, when no Worker named `workerName` exists in your account. After that, the resource is applied and you ship changes with `wrangler deploy` as usual.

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

The site is served at `https://<workerName>.<your-subdomain>.workers.dev`. A new Cloudflare account picks its `workers.dev` subdomain during the first deploy.

Destroying the resource deletes the Worker from Cloudflare with `wrangler delete`. The project folder stays.

## Notes

- `workerName` may contain lowercase letters, numbers and dashes, up to 63 characters, and can't start or end with a dash.
- If your login can access more than one Cloudflare account, set `accountId`. `wrangler whoami` lists the accounts.
