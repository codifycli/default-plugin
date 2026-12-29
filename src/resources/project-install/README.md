# project-install

Most projects will have dependencies listed in a file like `package.json`, `requirements.txt` or `Gemfile`, and installed with a package manager. Before you can run a project you've just cloned, you need to install those dependencies.

This resource uses the right package manager to run the install: `npm install`, `pnpm install`, `yarn`, `bun install`, `uv sync`, `poetry install`, `pipenv install`, `pip install -r requirements.txt`, `bundle install`, `go mod download`, the Maven and Gradle dependency downloads, or `vcpkg install` and `conan install` for C and C++ projects. Part of the [Project dependencies group](https://codifycli.com/resources/groups/project-install).

## How it works

Codify selects the package managers (one per ecosystem) based on the files in `directory`, for example `pnpm-lock.yaml` for pnpm or `uv.lock` for uv. A project with a Node.js frontend and a Python backend gets both, and a project with none of these files (docs, shell scripts) is left alone. You can set `packageManagers` to select them yourself.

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

After a successful install, Codify creates a `.codify-project-install.json` marker containing the state of the project's manifests and lockfiles. Subsequent apply operations only run an install again if these files have changed, making the resource cheap to keep in a config.

- `frozenLockfile` installs exactly what the lockfile says and fails if it's out of date (`npm ci`, `pnpm install --frozen-lockfile`, `yarn install --immutable`, `uv sync --locked` and so on).
- `args` are appended to every install command.
- `env` sets environment variables for the install, for example a token for a private registry. Values are hidden in the plan.
- `virtualEnv` applies to pip only: the environment to install into, relative to the project. Without it, Codify uses an existing `.venv`, `venv` or `env`, or creates `.venv`.

Codify applies the tools that a project needs first in the same config: Node.js installers, pnpm, uv, pyenv, rbenv, jenv and so on.

If a Node.js project has an `.nvmrc` or `.node-version`, Codify uses fnm or nvm (whichever is installed) to run the project with the specified version. If the specified version isn't installed, Codify installs it before installing the dependencies (`nvm install`, `fnm use --install-if-missing`).

Maven and Gradle projects with a wrapper (`mvnw`, `gradlew`) only need Java to be installed. For Maven, Codify runs `dependency:go-offline` and then checks offline on the next apply that everything is in `~/.m2`. For Gradle, Codify downloads the Gradle version pinned by the wrapper and the dependencies for the root project, and installs again if a build file changes. The rest is fetched by your IDE when you import the project.

For C and C++ projects that include a `vcpkg.json`, Codify runs `vcpkg install` to build the libraries listed in the manifest into `vcpkg_installed`. Projects that include a `conanfile.txt` or `conanfile.py` run `conan install . --build=missing`, and Codify leaves its marker in `build`, the directory where Conan's CMake layout writes its files. If a project includes both, Codify uses vcpkg unless you configure `packageManagers`. You can install vcpkg or Conan first using the [vcpkg](https://codifycli.com/resources/vcpkg) or [conan](https://codifycli.com/resources/conan) resource.

Destroying the resource has no effect. If you want to delete `node_modules` or the virtual environment, you must do so yourself.

## Notes

- pnpm 11 and newer stop the install when a dependency has an install script you haven't approved (`ERR_PNPM_IGNORED_BUILDS`). Codify doesn't approve them for you, since approving runs that package's code. The error names the packages and the `pnpm approve-builds` command that allows them.
- On macOS, native dependencies need a compiler, so Codify adds the Xcode Command Line Tools to the plan when they're missing.
- To install several projects with the same options, use [project-installs](https://codifycli.com/resources/project-installs).
