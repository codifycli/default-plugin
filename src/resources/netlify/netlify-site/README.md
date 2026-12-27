# netlify-site

[Netlify](https://www.netlify.com) is a service that builds and hosts websites. Every site hosted by Netlify gets a free address at `https://<name>.netlify.app`. The `<name>` must be unique across all of Netlify.

This resource creates a Netlify site and deploys a project folder to it, so that a site cloned during setup is online by the end of the apply. This resource is part of the [Netlify group](https://codifycli.com/resources/groups/netlify).

## How it works

Codify uses the site's `netlify.app` address to look it up. If it doesn't exist, it runs these in `directory`:

1. `netlify sites:create --name <siteName>`, with `--account-slug` when `team` is set
2. `netlify deploy --prod --site <siteName>`, with `--dir` when `publishDirectory` is set

The deploy runs the build on your machine exactly like Netlify's servers do, by reading `netlify.toml` if there is one or detecting the framework otherwise. Before running it, install the project's packages with [project-install](https://codifycli.com/resources/project-install).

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

Once deployed, the site exists and the resource is applied. To deploy changes, run `netlify deploy --prod --site <siteName>` from the folder, set `redeploy` to `true` to rebuild and deploy on each apply, or link the repository in the Netlify dashboard to deploy on each push.

At the end of the apply, the summary includes the site address, `https://<siteName>.netlify.app`.

## Destroying

When the resource is destroyed, the site and all of its deploys on Netlify are deleted. The address stops working. Your local folder remains.

## Notes

- If someone else already uses the name, creating the site fails and the apply asks you to pick another `siteName`.
- Site names may contain lowercase letters, numbers and dashes, up to 63 characters.
