# firebase-auth

The [Firebase CLI](https://firebase.google.com/docs/cli) (`firebase`) works with the Firebase projects of the Google account it's logged in to. Logging in opens Google's sign in page in the browser, like signing in to any Google site.

This resource logs the CLI in. The login is also what fastlane's Firebase App Distribution plugin uses to upload builds, so nothing else has to be set up for [fastlane-lane](https://codifycli.com/resources/fastlane-lane). Part of the [Firebase group](https://codifycli.com/resources/groups/firebase).

## How it works

Codify checks the login with `firebase projects:list --json`, which fails when no one is logged in. Then it runs `firebase login` in your terminal. The CLI first asks two yes or no questions (whether to turn on Gemini in Firebase, and whether Google may collect usage statistics), then opens the browser. Sign in with the Google account you want your projects in. A Gmail account works: Firebase's free plan needs no credit card.

```json
[
  { "type": "firebase-cli" },
  { "type": "firebase-auth" }
]
```

In a VM, a container or over SSH, set `noLocalhost` to log in by copying a code from the browser into the terminal instead.

## Destroying

Runs `firebase logout`.

## Notes

- The CLI keeps the login in `~/.config/configstore/firebase-tools.json`. Anyone who can read that file can use your Firebase projects.
- On a CI server, use a service account instead of a login.
