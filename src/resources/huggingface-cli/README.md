# huggingface-cli

[Hugging Face](https://huggingface.co) is where most open AI models are published, from base models like Llama, Qwen and Gemma to the fine-tunes people train on top of them. Its command line tool, `hf`, downloads models and datasets from the Hub, uploads your own and manages your login.

This resource installs `hf`. Part of the [Hugging Face CLI group](https://codifycli.com/resources/groups/huggingface-cli).

## How it works

On macOS, Codify installs the `hf` Homebrew formula. On Linux (and WSL), it runs Hugging Face's official installer, which creates a Python virtual environment in `~/.hf-cli` and links `hf` into `~/.local/bin`. The installer needs Python 3 with its `venv` module, so Codify installs `python3-venv` first on Debian and Ubuntu when it's missing. If `~/.local/bin` isn't on your PATH yet, Codify adds it to your shell startup file.

```json
[
  { "type": "huggingface-cli" },
  { "type": "huggingface-cli-auth" }
]
```

Public models download without an account. Private repos and gated models (the ones that ask you to accept terms on their page, like Llama) need [huggingface-cli-auth](https://codifycli.com/resources/huggingface-cli-auth).

To run a model from Hugging Face on your machine, list it under `huggingfaceModels` on [ollama](https://codifycli.com/resources/ollama).

## Destroying

Destroying the resource uninstalls `hf` when Homebrew or the official installer put it there. An `hf` you installed with pip or uv is left alone. Your login and the files `hf` downloaded to `~/.cache/huggingface` are kept.
