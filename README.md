# Codify default plugin

The resources behind [Codify](https://github.com/codifycli/codify), the ultimate installation tool.

This plugin includes the resources that Codify installs on macOS, Linux and Windows: package managers, languages and version managers, editors, apps, shell settings and more. On Windows, most of them run inside WSL, but some, such as winget, Windows settings and Windows Terminal, run on Windows itself. The CLI downloads this plugin the first time it runs, so you don't install it yourself.

## Find a resource

Every resource is listed in the [registry](https://codifycli.com/resources) with its parameters and examples, and `codify browse --resources` searches them from your terminal.

![codify browse --resources searching for docker](.github/assets/browse-resources.gif)

Missing a tool? Ask for it with the request form on the [resources page](https://codifycli.com/resources), or [open an issue](https://github.com/codifycli/default-plugin/issues).

## Add a resource

This repo is set up for coding agents. `CLAUDE.md` contains the full reference for the framework. The `create-resource` skill walks the agent through researching the tool, writing the resource and its tests, and opening a pull request.

```sh
git clone https://github.com/codifycli/default-plugin.git
cd default-plugin
npm install
claude "Add a resource for the jq CLI"
```

Prefer to write it by hand? Follow [Write a resource](https://codifycli.com/docs/developer-guide/write-a-resource) in the developer guide.

## Develop

```sh
npm run build       # bundle the plugin into dist/
npm run test:unit   # unit tests, safe to run anywhere
```

Integration tests install and remove real software, so run them in a VM or let CI run them, never on your own machine. See [Testing](https://codifycli.com/docs/developer-guide/testing) for both.

## License

ISC
