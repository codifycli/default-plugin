# web-app

[Next.js](https://nextjs.org) and [React](https://react.dev) are the most common ways to build a website in JavaScript. React renders the page from components that you write. Next.js builds on React and adds pages, routing and code that runs on a server. Both have official commands that create a new, empty app with everything wired up: `create-next-app` for Next.js, and `create-vite` for a React app built with [Vite](https://vite.dev).

This resource runs the command for you, no questions asked, so a config can start a website from nothing.

## How it works

Codify runs the generator with `npx` in the parent folder. Node.js has to be installed first (with [nvm](https://codifycli.com/resources/nvm) or [fnm](https://codifycli.com/resources/fnm)):

- `next`: `create-next-app` with TypeScript, Tailwind CSS, ESLint and the App Router, code in `app/` and the `@/*` import alias. It uses npm.
- `react`: `create-vite` with the `react-ts` template (React and TypeScript). `npm run build` writes a static site to `dist`.

It does not install packages and it does not create a Git repository. Add a [project-install](https://codifycli.com/resources/project-install) for the same folder to install packages, and run `git init` when you want version control.

The app is only created if the folder doesn't exist. After that, Codify only checks that the folder exists, so it never touches your changes and leaves an existing folder alone.

```json
[
  { "type": "nvm", "nodeVersions": ["lts"], "global": "lts" },
  { "type": "web-app", "framework": "next", "directory": "~/projects/my-website" },
  { "type": "project-install", "directory": "~/projects/my-website", "dependsOn": ["web-app"] }
]
```

Start it with `cd ~/projects/my-website && npm run dev`. Next.js serves on http://localhost:3000 and Vite on http://localhost:5173.

## Destroying

Nothing is deleted. The folder keeps your work. If you no longer want it, you can remove it yourself.

## Notes

- create-next-app names the app after its folder, so for `next` the folder name has to be a valid npm package name: lowercase letters, numbers, dashes, dots and underscores.
- The latest version of each generator is used, so a new app gets whatever Next.js or Vite is current.
- To put the app online, add [cloudflare-worker](https://codifycli.com/resources/cloudflare-worker), [vercel-project](https://codifycli.com/resources/vercel-project), [netlify-site](https://codifycli.com/resources/netlify-site) or, for the React app, [github-pages](https://codifycli.com/resources/github-pages).
