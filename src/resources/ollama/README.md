# ollama

[Ollama](https://ollama.com) runs large language models like Llama, Mistral and Gemma on your own machine. It downloads models with one command and serves them through a local API, so you can use AI models offline and without sending data to a cloud service.

This resource installs Ollama and pulls the models you list.

## How it works

On macOS, Ollama is installed with Homebrew and started as a background service with `brew services`. On Linux, Codify runs Ollama's install script, which registers a systemd service.

Each entry in `models` is downloaded with `ollama pull`. Use names from the [Ollama library](https://ollama.com/library), with a tag to pick a size:

```json
[
  {
    "type": "ollama",
    "models": ["llama3.2", "qwen2.5-coder:7b"]
  }
]
```

If the Ollama server isn't running when models are pulled, Codify starts it. Removing a model from the list deletes it with `ollama rm` on the next apply. Models you pulled by hand with `ollama pull` stay.

## Destroying

`codify destroy ollama` asks which models to delete, or whether to remove Ollama itself. Removing Ollama stops the service and uninstalls it; on Linux it also deletes the service, the `ollama` user and the downloaded models in `/usr/share/ollama`.

## Notes

- Models are several gigabytes each. The first apply can take a long time on a slow connection.
