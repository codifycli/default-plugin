# wait-for-user

Some setup steps can only be done by a person: clicking the link in a verification email, approving a sign in on your phone, asking a teammate for access to a repository. When a later step depends on one of them, the apply has to stop and wait.

This resource pauses the apply and shows a message saying what to do. It carries on once you press a key. It never runs a command, so a config or template that uses it can't do anything on your machine through it. Use [action](https://codifycli.com/resources/action) when the step can be scripted.

## How it works

Codify can't tell whether you did the step, so `wait-for-user` is in every plan and asks on every apply. The apply stops under the resource's row and shows the `title` in bold (or "Waiting for you"), then the `message`, then the `link` if you gave one. Press any key to go on, or Ctrl+C to stop the apply:

```
⠋ Applying resource wait-for-user  12s

  ◇  Waiting for you
  │  Verify your Cloudflare email
  │  Click the link in the email Cloudflare sent when you signed up. Cloudflare won't deploy Workers until you do.
  │
  │  https://dash.cloudflare.com/profile

any key continue · ctrl+c cancel
```

Older versions of the CLI show the same text without the frame.

Give it a `name` and point `dependsOn` at it from the resources that need the step, so they wait for it:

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
