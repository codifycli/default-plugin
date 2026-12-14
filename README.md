<p align="center">
  <img src=".github/assets/logo.svg" width="64" height="64" alt="Codify">
</p>

<h1 align="center">Codify default plugin</h1>

<p align="center">
  The resources behind <a href="https://github.com/codifycli/codify">Codify</a>, the ultimate installation tool.
</p>

<p align="center">
  <a href="https://codifycli.com/resources">Resources</a> •
  <a href="https://codifycli.com/docs/developer-guide">Developer guide</a> •
  <a href="https://discord.com/invite/PfUYbb4GSM">Discord</a>
</p>

This plugin has the resources Codify installs on macOS and Linux: package managers, languages and version managers, editors, apps, shell settings and more. The CLI downloads it the first time it runs, so you don't install it yourself.

## Find a resource

Every resource is listed in the [registry](https://codifycli.com/resources) with its parameters and examples, and `codify browse --resources` searches them from your terminal.

<img src=".github/assets/browse-resources.gif" alt="codify browse --resources searching for docker" width="800">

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
