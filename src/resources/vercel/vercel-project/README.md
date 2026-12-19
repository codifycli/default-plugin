# vercel-project

[Vercel](https://vercel.com) builds and hosts websites and web apps. Every site lives in a Vercel project, and a project on the free plan is served at `https://<name>.vercel.app`.

This resource creates a Vercel project and deploys a folder to it, so a site you clone during setup is online by the time the apply finishes. Part of the [Vercel group](https://codifycli.com/resources/groups/vercel).

## How it works

Codify checks for the project with `vercel project inspect`. When it doesn't exist, Codify runs these in `directory`:

1. `vercel project create <projectName>`
2. `vercel link --yes --project <projectName>`, which writes a `.vercel` folder that ties the folder to the project
3. `vercel deploy --prod --yes`

Vercel detects the framework and builds the site on its servers, so nothing is built on your machine. Next.js, Astro, Vite, SvelteKit and most others need no settings.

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

The deploy happens once. After that, the project exists and the resource is applied, so run `vercel deploy --prod` in the folder to ship changes. Set `redeploy` to `true` to deploy again on every apply, or connect the GitHub repository in the Vercel dashboard to deploy every push.

After a deploy, the summary at the end of the apply lists the project's address, the one Vercel aliased the deploy to (`https://<projectName>.vercel.app` unless Vercel had to change the name).

Set `team` to a team slug to deploy to a team instead of your personal account.

## Destroying

Destroying the resource runs `vercel project delete`, which deletes the project and all of its deployments on Vercel. The site goes offline. Your local folder and the `.vercel` link in it stay.

## Notes

- Project names are lowercase and may contain letters, numbers, dots, underscores and dashes.
- When `<projectName>.vercel.app` is already taken by someone else, Vercel adds a suffix. The deploy output shows the address.
