# web-app

[Next.js](https://nextjs.org) and [React](https://react.dev) are the most common ways to build a website in JavaScript. React draws the page from components you write. Next.js is built on React and adds pages, routing and code that runs on a server. Each has an official command that creates a new, empty app with everything wired up: `create-next-app` for Next.js, and `create-vite` for a React app built with [Vite](https://vite.dev).

This resource runs that command for you, without the questions, so a config can start a website from nothing.

## How it works

Codify runs the generator in the parent folder with `npx`, so Node.js has to be installed first (with [nvm](https://codifycli.com/resources/nvm) or [fnm](https://codifycli.com/resources/fnm)):

- `next`: `create-next-app` with TypeScript, Tailwind CSS, ESLint and the App Router, code in `app/` and the `@/*` import alias. It uses npm.
- `react`: `create-vite` with the `react-ts` template (React and TypeScript). `npm run build` writes a static site to `dist`.

The packages aren't installed and no Git repository is created. Add a [project-install](https://codifycli.com/resources/project-install) for the same folder to install them, and run `git init` when you want version control.

The app is created once, when the folder doesn't exist. After that Codify only checks that the folder is there, so your changes are never touched and a folder you already have is left alone.

```json
[
  { "type": "nvm", "nodeVersions": ["lts"], "global": "lts" },
  { "type": "web-app", "framework": "next", "directory": "~/projects/my-website" },
  { "type": "project-install", "directory": "~/projects/my-website", "dependsOn": ["web-app"] }
]
```

Then start it with `cd ~/projects/my-website && npm run dev`. Next.js serves on http://localhost:3000 and Vite on http://localhost:5173.

## Destroying

Nothing is deleted: the folder holds your work. Remove it yourself if you don't want it anymore.

## Notes

- create-next-app names the app after its folder, so for `next` the folder name has to be a valid npm package name: lowercase letters, numbers, dashes, dots and underscores.
- The latest version of each generator is used, so a new app gets whatever Next.js or Vite is current.
- To put the app online, add [cloudflare-worker](https://codifycli.com/resources/cloudflare-worker), [vercel-project](https://codifycli.com/resources/vercel-project), [netlify-site](https://codifycli.com/resources/netlify-site) or, for the React app, [github-pages](https://codifycli.com/resources/github-pages).
