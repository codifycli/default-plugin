# vercel-auth

The [Vercel CLI](https://vercel.com/docs/cli) has to be logged in to a Vercel account before it can deploy anything.

This resource logs it in through the browser. If you don't have an account yet, you can sign up for a free one on the same page, with GitHub, GitLab, Bitbucket or an email address. It needs [vercel](https://codifycli.com/resources/vercel). Part of the [Vercel group](https://codifycli.com/resources/groups/vercel).

## How it works

Codify runs `vercel login`, which asks how you want to log in and then opens the browser. The apply continues once you've confirmed. The resource counts as applied when `vercel whoami` prints a user, which also happens when a `VERCEL_TOKEN` environment variable is set.

```json
[
  { "type": "vercel" },
  { "type": "vercel-auth" }
]
```

Destroying the resource runs `vercel logout`.
