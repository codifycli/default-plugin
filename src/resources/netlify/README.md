# netlify

[Netlify](https://www.netlify.com) hosts websites. It builds your project and serves it from servers around the world, with HTTPS and a free `netlify.app` address. People use it for static sites and frameworks like Astro, Hugo, Gatsby and Next.js, and for extras like form handling and preview deploys of pull requests.

This resource installs the [Netlify CLI](https://docs.netlify.com/cli/get-started/), which builds, deploys and manages sites from the terminal. Part of the [Netlify group](https://codifycli.com/resources/groups/netlify).

## How it works

The CLI is the npm package `netlify-cli`, so Codify installs it with `npm install -g netlify-cli`. Put a Node.js installer in the same config and Codify applies it first:

```json
[
  { "type": "nvm", "nodeVersions": ["lts"], "global": "lts" },
  { "type": "netlify" }
]
```

If Node.js isn't available when the CLI is installed, the apply stops and asks for an `nvm` or `fnm` resource.

Destroying the resource runs `npm uninstall -g netlify-cli`.

## Related resources

- [netlify-auth](https://codifycli.com/resources/netlify-auth) logs the CLI in to your Netlify account.
- [netlify-site](https://codifycli.com/resources/netlify-site) builds a project and deploys it to Netlify.
