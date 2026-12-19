# gcloud

The [Google Cloud CLI](https://cloud.google.com/sdk) is how you work with Google Cloud from a terminal. The `gcloud` command deploys to Cloud Run, connects you to Kubernetes clusters on GKE, manages projects and permissions, and starts local emulators for Firestore and Pub/Sub. `gsutil` and `bq` come with it for Cloud Storage and BigQuery.

This resource installs the CLI with the extra components you list (kubectl, the GKE auth plugin, emulators), puts them on your PATH, sets your default project and signs you in through the browser.

## How it works

```json
[
  {
    "type": "gcloud",
    "components": ["kubectl", "gke-gcloud-auth-plugin"],
    "project": "my-app-prod",
    "interactiveLogin": true,
    "applicationDefaultCredentials": true
  }
]
```

On macOS, Codify installs Homebrew's `gcloud-cli` cask. On Linux it downloads Google's archive for your CPU, unpacks it to `~/google-cloud-sdk` and runs its `install.sh` without questions. The x86_64 archive brings its own Python. On ARM Linux, Codify installs `python3` first if it's missing. Codify uses the archive on Linux because gcloud from apt, dnf or snap can't install components.

Codify adds the SDK's `bin` folder to the end of PATH in your `.zshrc` or `.bashrc`. That's the folder where components like `kubectl` and `gke-gcloud-auth-plugin` end up. Homebrew only links `gcloud`, `gsutil` and `bq`, so with a plain `brew install` kubectl is installed but not found. The folder goes at the end of PATH so it never replaces a kubectl you installed another way.

Components are installed with `gcloud components install`. `codify destroy gcloud` can remove them one by one with `gcloud components remove`. `gcloud components list` shows what's available. The components every install comes with (`core`, `bq`, `gsutil` and a few helpers) are left out of the list.

`project` runs `gcloud config set project`, so commands without `--project` use it. Taking it out of the config leaves the project set.

gcloud keeps two separate sign-ins, and both open your browser:

- `interactiveLogin` runs `gcloud auth login`. This one is for the `gcloud` command itself.
- `applicationDefaultCredentials` runs `gcloud auth application-default login`. Client libraries (your own code), Terraform and the emulators use these credentials, not the CLI's. People usually find out about this second sign-in from an error message.

Codify only signs in when no account is signed in yet (or no application default credentials exist). Setting either option to `false` doesn't sign you out.

## Destroying

`codify destroy gcloud` asks which components to remove, or whether to remove gcloud itself. Removing gcloud takes the PATH line out of your startup file and uninstalls it: `~/google-cloud-sdk` is deleted on Linux, and the cask is uninstalled on macOS. A gcloud installed with apt or dnf is uninstalled with your package manager. Any other install (snap, a folder you unpacked by hand) is left alone with a message.

Your sign-ins and settings in `~/.config/gcloud` stay. Delete that folder to sign out everywhere.

## Notes

- If gcloud is already installed with apt, dnf or snap, Codify uses it, but `components` fails with an explanation. Install the matching package instead (`google-cloud-cli-gke-gcloud-auth-plugin`, `kubectl`), or uninstall that gcloud so Codify can install the archive.
- The Firestore, Datastore and Pub/Sub emulators need Java 11 or newer. Install it with [jenv](https://codifycli.com/resources/jenv) or your package manager.
- To push images to Artifact Registry, run `gcloud auth configure-docker <region>-docker.pkg.dev` once. [docker](https://codifycli.com/resources/docker) installs Docker.
- Signing in needs a browser. On a server without one, gcloud prints a link to open on another machine and asks you to paste back the code.
