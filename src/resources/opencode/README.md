# opencode

[OpenCode](https://opencode.ai) is an open source AI coding agent for the terminal. It reads your project, edits files and runs commands to make the change you describe in plain language. It supports almost any model: Claude, GPT and Gemini using your own account, or a model running on your computer in [Ollama](https://codifycli.com/resources/ollama) or LM Studio.

This resource installs OpenCode and manages global settings in `~/.config/opencode/opencode.json`.

## How it works

On macOS, Codify uses Homebrew to install the `opencode` formula. On Linux, it uses OpenCode's install script to place the binary in `~/.opencode/bin` and add it to your PATH.

Codify merges `config` into `~/.config/opencode/opencode.json` (or `opencode.jsonc`, if that's what you have). Any key you declare is replaced as a whole, and keys you don't declare are kept. Common keys are `model` (as `provider/model`), `default_agent` (`build` or `plan`), `instructions`, `providers` and `mcp`. Codify also adds the `$schema` line, so editors can validate the file. If you have an `opencode.jsonc`, its comments are lost when Codify writes it.

```json
[
  {
    "type": "ollama",
    "huggingfaceModels": [{ "repo": "Qwen/Qwen3-8B-GGUF", "name": "qwen3-coding", "contextLength": 32768 }]
  },
  {
    "type": "opencode",
    "config": { "model": "ollama/qwen3-coding" },
    "dependsOn": ["ollama"]
  }
]
```

OpenCode automatically discovers models from Ollama running on the same computer. You don't need a `providers` entry for a local model. However, you do need to give the model a long context. At Ollama's default of 4,096 tokens, the agent will run out of room to fit its tools and answer with nonsense. You need to give the model at least 32,768 tokens of context, as in the `contextLength` above.

## Destroying

Destroying runs `opencode uninstall`, which stops OpenCode's background server and clears its cache, then removes the formula (macOS) or `~/.opencode` and its PATH line (Linux). It also removes the declared keys from `opencode.json`. Your sessions, logins and the rest of your settings are kept in `~/.config/opencode` and `~/.local/share/opencode`.

## Notes

- Sign in to a provider by running `opencode` and typing `/connect`. Logins aren't part of this resource.
- Settings for one repository go in an `opencode.json` at the root of that repository, which OpenCode reads on top of these.
- Alternatives: [claude-code](https://codifycli.com/resources/claude-code) and [codex](https://codifycli.com/resources/codex).
