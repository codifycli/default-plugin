# wrangler-auth

[Wrangler](https://developers.cloudflare.com/workers/wrangler/), Cloudflare's command line tool, has to be signed in to a Cloudflare account before it can deploy anything.

This resource signs Wrangler in through the browser. People without an account can sign up for a free one on the same page. It needs [wrangler](https://codifycli.com/resources/wrangler). Part of the [Cloudflare Workers group](https://codifycli.com/resources/groups/cloudflare).

## How it works

Codify runs `wrangler login`, which opens the browser. The apply continues once you've approved access. The resource counts as applied when `wrangler whoami` reports a login, including a login through the `CLOUDFLARE_API_TOKEN` environment variable.

```json
[
  { "type": "wrangler" },
  { "type": "wrangler-auth" }
]
```

In a VM, a container or an SSH session, the browser can't reach Wrangler's localhost callback. Set `device` to log in with a device code instead: Wrangler prints a code and a URL that you open on any device.

By default, Wrangler stores its OAuth credentials in a file in your home directory. Set `useKeyring` to keep them in the OS keychain instead.

Destroying the resource runs `wrangler logout`.
