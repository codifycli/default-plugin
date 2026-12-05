# wrangler

[Cloudflare Workers](https://developers.cloudflare.com/workers/) run JavaScript and TypeScript on Cloudflare's network, close to your users, without servers to manage. [Wrangler](https://developers.cloudflare.com/workers/wrangler/) is the command line tool for them: it creates projects, runs them locally and deploys them, and also manages Pages, R2 storage and D1 databases.

This resource installs Wrangler. Part of the [Cloudflare Workers group](https://codifycli.com/resources/groups/cloudflare).

## How it works

Wrangler is an npm package, so Codify installs it with `npm install -g wrangler`. It needs Node.js 22.12 or newer. Put a Node.js installer in the same config and Codify applies it first:

```json
[
  { "type": "nvm", "nodeVersions": ["lts"], "global": "lts" },
  { "type": "wrangler" }
]
```

If no suitable Node.js is active when Wrangler is installed, the apply stops and says which version it found.

Destroying the resource runs `npm uninstall -g wrangler`.

## Related resources

- [wrangler-auth](https://codifycli.com/resources/wrangler-auth) logs Wrangler in to your Cloudflare account.
- [cloudflare-worker](https://codifycli.com/resources/cloudflare-worker) deploys a project to Cloudflare Workers.

## Notes

- Projects often pin their own Wrangler version in `package.json`. Use `npx wrangler` inside those projects; the global install is for everything else.
