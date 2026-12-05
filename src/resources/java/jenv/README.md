# jenv

[jenv](https://www.jenv.be) switches between Java versions. Unlike most version managers it doesn't download Java: you install JDKs yourself (with Homebrew, for example) and register them with jenv, which then picks the right one per project or for your user.

This resource installs jenv, registers the JDKs you list and sets the global Java version.

## How it works

On macOS, jenv is installed with Homebrew. On Linux, Codify clones it from GitHub into `~/.jenv`. The lines that load jenv are added to your shell startup file, and jenv's `export` plugin is enabled so `JAVA_HOME` follows the selected version.

jenv doesn't install Java by itself; it only switches between JDKs that are already installed. Each entry in `add` is either:

- the path to a JDK home, for example `/Library/Java/JavaVirtualMachines/temurin-21.jdk/Contents/Home`, which is registered with `jenv add`, or
- a Java major version such as `17` or `21`, which Codify installs first (the `openjdk@<version>` formula from Homebrew on macOS, the `openjdk-<version>-jdk` package from apt on Linux) and then registers.

`global` is set with `jenv global` and takes a version name as `jenv versions` prints it:

```json
[
  {
    "type": "jenv",
    "add": ["17", "21"],
    "global": "21"
  }
]
```

Removing an entry from `add` unregisters it with `jenv remove`. JDKs that Codify installed from a version number are uninstalled too.

## Destroying

Destroying uninstalls jenv, deletes `~/.jenv` and removes the jenv lines from your shell startup file. The JDKs themselves stay installed.

## Notes

- Installing a JDK from a version number on Linux only works on distributions with apt.
- Open a new terminal after the first apply so your shell loads jenv.
