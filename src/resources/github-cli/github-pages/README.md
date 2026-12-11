# github-pages

[GitHub Pages](https://pages.github.com) serves a website straight from a GitHub repository for free. A repository named `<your-login>.github.io` is served at `https://<your-login>.github.io`, and any other repository at `https://<your-login>.github.io/<repository>/`. Pages only serves files: it suits static sites like Astro, Hugo or plain HTML, not apps that run server code.

This resource builds a site and publishes it to Pages with the [GitHub CLI](https://codifycli.com/resources/github-cli). It needs [github-cli-auth](https://codifycli.com/resources/github-cli-auth) to be signed in. Part of the [GitHub CLI group](https://codifycli.com/resources/groups/github-cli).

## How it works

Codify asks GitHub whether Pages is on for the repository. When it's off, Codify:

1. Creates the repository as a public one if it doesn't exist. Without `repository`, that's `<your-login>.github.io`.
2. Builds the site in `directory` with `buildCommand`, or the `build` script from `package.json`.
3. Copies the `publishDirectory` (`dist` by default) to a temporary folder, adds a `.nojekyll` file so GitHub serves folders like `_astro` as they are, and force pushes it to the repository's `gh-pages` branch.
4. Turns Pages on for the `gh-pages` branch.

The project's own git history isn't touched: only the build output goes to `gh-pages`. GitHub needs about a minute for the first build of the site.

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

The site is published once. After that Pages is on and the resource is applied. Set `redeploy` to `true` to build and publish again on every apply, or set up a GitHub Actions workflow that publishes on every push.

After publishing, the summary at the end of the apply lists the address the site will be served at. GitHub builds it first, which usually takes under a minute.

## Destroying

Destroying the resource turns Pages off for the repository, so the site goes offline. The repository and its `gh-pages` branch stay.

## Notes

- A site in any repository other than `<your-login>.github.io` is served under `/<repository>/`. Most frameworks build for the root by default, so links and styles break there until you set the base path (`base` in Astro, `basePath` in Next.js).
- Pages on a private repository needs a paid GitHub plan, which is why Codify creates the repository as a public one.
