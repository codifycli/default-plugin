# gcloud

The [Google Cloud CLI](https://cloud.google.com/sdk) is the command-line tool for working with Google Cloud. Use the `gcloud` command to deploy to Cloud Run, connect to Kubernetes clusters on GKE, manage projects and permissions, and run local emulators for Pub/Sub and Firestore. It also includes `bq` and `gsutil` for BigQuery and Cloud Storage.

This resource installs the CLI and extra components (kubectl, GKE auth plugin, emulators) you list, adds them to your PATH, sets your default project and signs you in via the browser.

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

On macOS, Codify installs Homebrew's `gcloud-cli` cask. On Linux, Codify downloads Google's archive for your CPU, unpacks it into `~/google-cloud-sdk` and runs its `install.sh` without questions. The x86_64 archive includes its own Python. For ARM Linux, Codify installs `python3` if it's missing. Codify uses the archive on Linux because gcloud installed via apt, dnf or snap cannot install components.

The SDK's `bin` folder is added to the end of PATH in your `.zshrc` or `.bashrc`. This folder is where components like `kubectl` and `gke-gcloud-auth-plugin` are installed. Homebrew links only `gcloud`, `gsutil` and `bq`, so a plain `brew install` will install kubectl but it won't be found. The folder is added to the end of PATH so it will never replace a kubectl installed via other means.

Components are installed with `gcloud components install`. You can use `codify destroy gcloud` to remove components one by one with `gcloud components remove`. `gcloud components list` will list the available components. This list excludes the components that are installed by default (`core`, `bq`, `gsutil` and a few helpers).

`project` executes `gcloud config set project` so that commands without `--project` use that project. Removing it from the config doesn't unset the project.

gcloud has two separate sign-ins, both of which use your browser:

- `interactiveLogin` runs `gcloud auth login`. This one is for the `gcloud` command itself.
- `applicationDefaultCredentials` runs `gcloud auth application-default login`. Client libraries (your own code), Terraform and the emulators use these credentials, not the CLI's. People usually find out about this second sign-in from an error message.

Codify only signs in when no account is signed in yet (or no application default credentials exist). Setting either option to `false` does not sign you out.

## Destroying

`codify destroy gcloud` asks you which components to remove, or if you want to remove gcloud itself. If you remove gcloud, the PATH line is removed from your startup file, and gcloud is uninstalled: on Linux, `~/google-cloud-sdk` is deleted, and on macOS, the cask is uninstalled. If you installed gcloud with apt or dnf, your package manager is used to uninstall it. If you installed it some other way (snap, or you unpacked a folder by hand), it's left alone and you get a message.

Sign-ins and settings are kept in `~/.config/gcloud`. Remove that folder to sign out everywhere.

## Notes

- If gcloud is already installed with apt, dnf or snap, Codify uses it, but `components` fails with an explanation. Install the matching package instead (`google-cloud-cli-gke-gcloud-auth-plugin`, `kubectl`), or uninstall that gcloud so Codify can install the archive.
- The Firestore, Datastore and Pub/Sub emulators need Java 11 or newer. Install it with [jenv](https://codifycli.com/resources/jenv) or your package manager.
- To push images to Artifact Registry, run `gcloud auth configure-docker <region>-docker.pkg.dev` once. [docker](https://codifycli.com/resources/docker) installs Docker.
- Signing in needs a browser. On a server without one, gcloud prints a link to open on another machine and asks you to paste back the code.
