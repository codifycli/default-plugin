# github-pages

[GitHub Pages](https://pages.github.com) is a free service that serves a website from a GitHub repository. A repository named `<your-login>.github.io` is served at `https://<your-login>.github.io`, and any other repository is served at `https://<your-login>.github.io/<repository>/`. Pages serves files, so it works for static sites such as Astro, Hugo or plain HTML, but not apps that run server code.

This resource uses the [GitHub CLI](https://codifycli.com/resources/github-cli) to build a site and publish it to Pages. It requires [github-cli-auth](https://codifycli.com/resources/github-cli-auth) to be signed in. Part of the [GitHub CLI group](https://codifycli.com/resources/groups/github-cli).

## How it works

Codify checks with GitHub to see if Pages is on for the repository. If it's off, Codify:

1. Creates the repository as a public one if it doesn't exist. Without `repository`, that's `<your-login>.github.io`.
2. Builds the site in `directory` with `buildCommand`, or the `build` script from `package.json`.
3. Copies the `publishDirectory` (`dist` by default) to a temporary folder, adds a `.nojekyll` file so GitHub serves folders like `_astro` as they are, and force pushes it to the repository's `gh-pages` branch.
4. Turns Pages on for the `gh-pages` branch.

Only the build output is pushed to `gh-pages`, so the project's own git history is left untouched. GitHub takes about a minute to build the site the first time.

```json
[
  { "type": "github-cli" },
  { "type": "github-cli-auth" },
  {
    "type": "git-repository",
    "repository": "https://github.com/me/portfolio.git",
    "directory": "~/projects/portfolio"
  },
  { "type": "project-install", "directory": "~/projects/portfolio" },
  { "type": "github-pages", "directory": "~/projects/portfolio" }
]
```

The site is published once. After that Pages is on and the resource is applied. To build and publish again on every apply, set `redeploy` to `true`. Alternatively, create a GitHub Actions workflow to publish on every push.

Once published, the apply ends with a summary showing the address where the site will be served. GitHub builds the site first, which usually takes under a minute.

## Destroying

Destroying the resource will disable Pages for the repository, and take the site offline. The repository and `gh-pages` branch will remain.

## Notes

- A site in any repository other than `<your-login>.github.io` is served under `/<repository>/`. Most frameworks build for the root by default, so links and styles break there until you set the base path (`base` in Astro, `basePath` in Next.js).
- Pages on a private repository needs a paid GitHub plan, which is why Codify creates the repository as a public one.
