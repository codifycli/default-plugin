# vercel

[Vercel](https://vercel.com) hosts websites and web apps. You give it a project, it builds it on its own servers and serves it worldwide. Personal projects are free and get a `vercel.app` address. Vercel makes Next.js, so Next.js apps run there without any changes. Astro, React, Vue, SvelteKit and plain HTML sites work too.

This resource installs the [Vercel CLI](https://vercel.com/docs/cli), which deploys and manages projects from the terminal. Part of the [Vercel group](https://codifycli.com/resources/groups/vercel).

## How it works

The CLI is an npm package, so Codify installs it with `npm install -g vercel`. Put a Node.js installer in the same config and Codify applies it first:

```json
[
  { "type": "nvm", "nodeVersions": ["lts"], "global": "lts" },
  { "type": "vercel" }
]
```

If Node.js isn't available when the CLI is installed, the apply stops and asks for an `nvm` or `fnm` resource.

Destroying the resource runs `npm uninstall -g vercel`.

## Related resources

- [vercel-auth](https://codifycli.com/resources/vercel-auth) logs the CLI in to your Vercel account.
- [vercel-project](https://codifycli.com/resources/vercel-project) deploys a project folder to Vercel.
