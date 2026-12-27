# vercel-project

[Vercel](https://vercel.com) is a platform that hosts and builds web apps and websites. Each site is a Vercel project, and projects on the free plan are served at `https://<name>.vercel.app`.

Creates a Vercel project and deploys a folder to it. When you clone a site during setup, it's live when the apply finishes. Part of the [Vercel group](https://codifycli.com/resources/groups/vercel).

## How it works

Codify checks for the project with `vercel project inspect`. If it doesn't exist, Codify runs these in `directory`:

1. `vercel project create <projectName>`
2. `vercel link --yes --project <projectName>`, which writes a `.vercel` folder that ties the folder to the project
3. `vercel deploy --prod --yes`

No build settings are needed for Next.js, Astro, Vite, SvelteKit, and most other frameworks. Vercel detects the framework and builds the site on its servers, so nothing is built on your machine.

```json
[
  { "type": "nvm", "nodeVersions": ["lts"], "global": "lts" },
  { "type": "vercel" },
  { "type": "vercel-auth" },
  {
    "type": "git-repository",
    "repository": "https://github.com/me/portfolio.git",
    "directory": "~/projects/portfolio"
  },
  {
    "type": "vercel-project",
    "projectName": "portfolio",
    "directory": "~/projects/portfolio"
  }
]
```

You only deploy once. Then, since the project exists and the resource is applied, use `vercel deploy --prod` in the folder to ship changes. To deploy again on every apply, set `redeploy` to `true`. Or, to deploy every push, connect the GitHub repository in the Vercel dashboard.

The summary at the end of the apply after a deploy shows the project's address, which is the address Vercel aliased the deploy to (`https://<projectName>.vercel.app` unless Vercel had to change the name).

To deploy to a team instead of your personal account, set `team` to a team slug.

## Destroying

Destroying the resource runs `vercel project delete` on the project. This deletes the project and all of its deployments on Vercel, taking the site offline. Your local folder and the `.vercel` link remain.

## Notes

- Project names are lowercase and may contain letters, numbers, dots, underscores and dashes.
- When `<projectName>.vercel.app` is already taken by someone else, Vercel adds a suffix. The deploy output shows the address.
