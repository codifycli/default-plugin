# wrangler

Installs [Wrangler](https://developers.cloudflare.com/workers/wrangler/), the command-line tool for Cloudflare Workers, Pages, R2, D1 and the rest of Cloudflare's developer platform.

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

- [wrangler-auth](wrangler-auth/README.md) logs Wrangler in to your Cloudflare account.
- [cloudflare-worker](cloudflare-worker/README.md) deploys a project to Cloudflare Workers.

## Notes

- Projects often pin their own Wrangler version in `package.json`. Use `npx wrangler` inside those projects; the global install is for everything else.
