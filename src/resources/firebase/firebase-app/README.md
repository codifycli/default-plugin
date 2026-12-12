# firebase-app

A Firebase project holds everything Firebase does for your app, and each app (an Android package, an iPhone bundle ID) is registered in it. [App Distribution](https://firebase.google.com/docs/app-distribution) is the part that sends test builds to people by email: they get a link, install the app, and get the next build the same way. There's no store review, so a build reaches your phone minutes after you upload it.

This resource sets that up for an Android app: it creates the project when you don't have one, registers the app, and walks you through turning App Distribution on. Part of the [Firebase group](https://codifycli.com/resources/groups/firebase).

## How it works

Codify uses the Firebase CLI logged in by [firebase-auth](https://codifycli.com/resources/firebase-auth), which is added for you when it's missing.

1. If your account has no project with `projectId`, Codify creates it with `firebase projects:create`. Project IDs are unique across all of Google Cloud, so the apply stops and asks for another one when it's taken. A Google account that never used Firebase has to accept the Firebase terms once: Codify opens the console page, waits while you accept them, then finishes the project.
2. If the project has no Android app with `androidPackageName`, Codify registers it with `firebase apps:create`.
3. Firebase turns App Distribution on with a button in the console, once per app, and has no command for it. Codify opens the page and waits while you click Get started.

```json
[
  { "type": "firebase-auth" },
  {
    "type": "firebase-app",
    "projectId": "yourname-notes",
    "projectName": "Notes",
    "androidPackageName": "com.yourname.notes"
  }
]
```

The package name must be the `applicationId` in the app's `build.gradle.kts`. It can't be changed after the app is registered.

Then upload builds with [fastlane-lane](https://codifycli.com/resources/fastlane-lane) and the lanes [fastlane-project](https://codifycli.com/resources/fastlane-project) writes, or with `firebase appdistribution:distribute`.

## Destroying

Does nothing. Deleting a project removes everything in it, so do that in the Firebase console (Project settings > Delete project) if you really mean it.

## Notes

- The free Spark plan is enough for App Distribution.
- If you skipped Get started, uploads fail with "App Distribution could not find your app". Open the App Distribution page of the project in the console and click it.
- Testers need an Android phone and a Google account or email address. They get an email to accept the first invite, then install builds from the Firebase App Tester app or the link in each email.
