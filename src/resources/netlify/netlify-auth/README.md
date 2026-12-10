# netlify-auth

The [Netlify CLI](https://docs.netlify.com/cli/get-started/) has to be logged in to a Netlify account before it can create or deploy sites.

This resource logs it in through the browser. If you don't have an account yet, you can sign up for a free one on the same page. It needs [netlify](https://codifycli.com/resources/netlify). Part of the [Netlify group](https://codifycli.com/resources/groups/netlify).

## How it works

Codify runs `netlify login`, which opens the browser to approve the CLI. The apply continues once you've authorized it. The resource counts as applied when `netlify api getCurrentUser` works, which also happens when a `NETLIFY_AUTH_TOKEN` environment variable is set.

```json
[
  { "type": "netlify" },
  { "type": "netlify-auth" }
]
```

Destroying the resource runs `netlify logout`.
