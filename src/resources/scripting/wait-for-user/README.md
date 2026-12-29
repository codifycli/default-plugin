# wait-for-user

Some setup steps need a person to complete them: clicking the link in a verification email, approving a sign in on your phone, asking a teammate for access to a repository. If a later step depends on one of these, the apply must stop and wait.

It pauses the apply and displays a message with instructions. The apply continues when you press a key. This resource never runs a command, so it cannot be used in a config or template to do anything on your machine. If the step can be scripted, use [action](https://codifycli.com/resources/action).

## How it works

Since Codify has no way of knowing whether you did the step, `wait-for-user` is included in every plan and asks on every apply. Under the resource's row, the apply stops and displays the `title` in bold (or "Waiting for you"), followed by the `message` and then the `link` if one was provided. To continue, press any key, or press Ctrl+C to cancel the apply:

```
⠋ Applying resource wait-for-user  12s

  ◇  Waiting for you
  │  Verify your Cloudflare email
  │  Click the link in the email Cloudflare sent when you signed up. Cloudflare won't deploy Workers until you do.
  │
  │  https://dash.cloudflare.com/profile

any key continue · ctrl+c cancel
```

The same text appears without a frame in older versions of the CLI.

Name it with `name`, and make the resources that need the step wait for it with `dependsOn`:

```json
[
  {
    "type": "wait-for-user",
    "name": "repo-access",
    "title": "Get access to the API repository",
    "message": "Ask in #dev-help for read access to my-org/api, and press a key once you can see it on GitHub.",
    "link": "https://github.com/my-org/api"
  },
  {
    "type": "git-repository",
    "repository": "git@github.com:my-org/api.git",
    "parentDirectory": "~/projects",
    "dependsOn": ["wait-for-user.repo-access"]
  }
]
```

## Notes

- There's nothing to destroy or import.
- Codify doesn't check your answer. If the step wasn't done, the resource after it is the one that fails.
- To wait for your SSH key to be added to GitHub, use [wait-github-ssh-key](https://codifycli.com/resources/wait-github-ssh-key), which checks that it worked before going on.
