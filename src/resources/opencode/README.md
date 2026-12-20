# opencode

[OpenCode](https://opencode.ai) is an open source AI coding agent for the terminal. You describe a change in plain language, and it reads your project, edits files and runs commands to make it. It works with almost any model: Claude, GPT and Gemini with your own account, or a model running on your computer in [Ollama](https://codifycli.com/resources/ollama) or LM Studio.

This resource installs OpenCode and manages its global settings in `~/.config/opencode/opencode.json`.

## How it works

On macOS, Codify installs the `opencode` formula with Homebrew. On Linux, it runs OpenCode's install script, which puts the binary in `~/.opencode/bin`, and adds that folder to your PATH.

`config` is merged into `~/.config/opencode/opencode.json` (or `opencode.jsonc`, when that's the file you have). Each key you declare is replaced as a whole, and keys you didn't declare stay. Common keys are `model` (as `provider/model`), `default_agent` (`build` or `plan`), `instructions`, `providers` and `mcp`. Codify also adds the `$schema` line, so editors can check the file. Comments in an `opencode.jsonc` are lost when Codify writes it.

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

OpenCode finds the models of an Ollama running on the same computer by itself, so a local model needs no `providers` entry. It does need a long context: at Ollama's usual 4,096 tokens the agent can't fit its tools and answers with nonsense. Give the model 32,768 tokens or more, as `contextLength` does above.

## Destroying

Destroying runs `opencode uninstall`, which stops OpenCode's background server and clears its cache, then removes the formula (macOS) or `~/.opencode` and its PATH line (Linux). The declared keys are taken out of `opencode.json`. Your sessions, logins and the rest of your settings stay in `~/.config/opencode` and `~/.local/share/opencode`.

## Notes

- Sign in to a provider by running `opencode` and typing `/connect`. Logins aren't part of this resource.
- Settings for one repository go in an `opencode.json` at the root of that repository, which OpenCode reads on top of these.
- Alternatives: [claude-code](https://codifycli.com/resources/claude-code) and [codex](https://codifycli.com/resources/codex).
