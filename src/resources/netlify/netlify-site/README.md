# netlify-site

[Netlify](https://www.netlify.com) builds and hosts websites. Each site gets a free address at `https://<name>.netlify.app`, and the name has to be unique across all of Netlify.

This resource creates a Netlify site and deploys a project folder to it, so a site you clone during setup is online when the apply finishes. Part of the [Netlify group](https://codifycli.com/resources/groups/netlify).

## How it works

Codify looks the site up by its `netlify.app` address. When it doesn't exist, Codify runs these in `directory`:

1. `netlify sites:create --name <siteName>`, with `--account-slug` when `team` is set
2. `netlify deploy --prod --site <siteName>`, with `--dir` when `publishDirectory` is set

The deploy runs the build on your machine the same way Netlify's servers would: it reads `netlify.toml` if there is one and otherwise detects the framework. Install the project's packages first with [project-install](https://codifycli.com/resources/project-install).

```json
[
  { "type": "nvm", "nodeVersions": ["lts"], "global": "lts" },
  { "type": "netlify" },
  { "type": "netlify-auth" },
  {
    "type": "git-repository",
    "repository": "https://github.com/me/blog.git",
    "directory": "~/projects/blog"
  },
  { "type": "project-install", "directory": "~/projects/blog" },
  {
    "type": "netlify-site",
    "siteName": "my-astro-blog",
    "directory": "~/projects/blog",
    "publishDirectory": "dist"
  }
]
```

The deploy happens once. After that the site exists and the resource is applied. Run `netlify deploy --prod --site <siteName>` in the folder to ship changes, set `redeploy` to `true` to build and deploy again on every apply, or connect the repository in the Netlify dashboard to deploy every push.

After a deploy, the summary at the end of the apply lists the site's address, `https://<siteName>.netlify.app`.

## Destroying

Destroying the resource deletes the site and all of its deploys on Netlify, and the address stops working. Your local folder stays.

## Notes

- If someone else already uses the name, creating the site fails and the apply asks you to pick another `siteName`.
- Site names may contain lowercase letters, numbers and dashes, up to 63 characters.
