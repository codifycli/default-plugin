# project-install

Most projects list their dependencies in a file such as `package.json`, `requirements.txt` or `Gemfile`, and a package manager installs them. A freshly cloned project won't run until that install is done.

This resource runs the install with the right package manager: `npm install`, `pnpm install`, `yarn`, `bun install`, `uv sync`, `poetry install`, `pipenv install`, `pip install -r requirements.txt`, `bundle install`, `go mod download`, the Maven and Gradle dependency downloads, or `vcpkg install` and `conan install` for C and C++ projects. Part of the [Project dependencies group](https://codifycli.com/resources/groups/project-install).

## How it works

Codify looks at the files in `directory` to pick the package managers (one per ecosystem), for example `pnpm-lock.yaml` for pnpm or `uv.lock` for uv. A project with a Node.js frontend and a Python backend gets both, and a project with none of these files (docs, shell scripts) is left alone. Set `packageManagers` to choose them yourself.

```json
[
  {
    "type": "git-repository",
    "repository": "git@github.com:my-org/web.git",
    "directory": "~/projects/web"
  },
  {
    "type": "project-install",
    "directory": "~/projects/web",
    "frozenLockfile": true
  }
]
```

After a successful install, Codify records the state of the project's manifests and lockfiles in a `.codify-project-install.json` marker. The next apply only installs again when those files have changed, so the resource is cheap to keep in a config.

- `frozenLockfile` installs exactly what the lockfile says and fails if it's out of date (`npm ci`, `pnpm install --frozen-lockfile`, `yarn install --immutable`, `uv sync --locked` and so on).
- `args` are appended to every install command.
- `env` sets environment variables for the install, for example a token for a private registry. Values are hidden in the plan.
- `virtualEnv` applies to pip only: the environment to install into, relative to the project. Without it, Codify uses an existing `.venv`, `venv` or `env`, or creates `.venv`.

Codify applies the tools a project needs first when they're in the same config: Node.js installers, pnpm, uv, pyenv, rbenv, jenv and so on.

Node.js projects with an `.nvmrc` or `.node-version` run with that version through fnm or nvm, whichever is installed. If the version isn't installed yet, Codify installs it before installing the dependencies (`nvm install`, `fnm use --install-if-missing`).

Maven and Gradle projects use their wrapper (`mvnw`, `gradlew`) when they have one, so only Java needs to be installed. Maven runs `dependency:go-offline`, and the next apply checks offline whether everything is in `~/.m2`. Gradle downloads the Gradle version the wrapper pins and the root project's dependencies, and installs again when a build file changes. Your IDE fetches the rest when it imports the project.

C and C++ projects with a `vcpkg.json` run `vcpkg install`, which builds the libraries it lists into `vcpkg_installed`. Projects with a `conanfile.txt` or `conanfile.py` run `conan install . --build=missing`, and Codify keeps its marker in `build`, where Conan's CMake layout writes its files. If a project has both, vcpkg wins unless you set `packageManagers`. Install vcpkg or Conan first with the [vcpkg](https://codifycli.com/resources/vcpkg) or [conan](https://codifycli.com/resources/conan) resource.

Destroying the resource does nothing. Delete `node_modules` or the virtual environment yourself if you want them gone.

## Notes

- pnpm 11 and newer stop the install when a dependency has an install script you haven't approved (`ERR_PNPM_IGNORED_BUILDS`). Codify doesn't approve them for you, since approving runs that package's code. The error names the packages and the `pnpm approve-builds` command that allows them.
- On macOS, native dependencies need a compiler, so Codify adds the Xcode Command Line Tools to the plan when they're missing.
- To install several projects with the same options, use [project-installs](https://codifycli.com/resources/project-installs).
