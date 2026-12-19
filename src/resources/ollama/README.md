# ollama

[Ollama](https://ollama.com) runs large language models like Llama, Mistral and Gemma on your own machine. It downloads models with one command and serves them through a local API, so you can use AI models offline and without sending data to a cloud service.

This resource installs Ollama, pulls the models you list and imports models from Hugging Face, such as fine-tunes.

## How it works

On macOS, Ollama is installed with Homebrew and started as a background service with `brew services`. On Linux, Codify runs Ollama's install script, which registers a systemd service. On Linux without systemd (WSL distros where it's turned off), Codify starts `ollama serve` in the background when it needs the server, and it has to be started again after a restart.

Each entry in `models` is downloaded with `ollama pull`. Use names from the [Ollama library](https://ollama.com/library), with a tag to pick a size:

```json
[
  {
    "type": "ollama",
    "models": ["llama3.2", "qwen2.5-coder:7b"]
  }
]
```

Removing a model from the list deletes it with `ollama rm` on the next apply. Models you pulled by hand with `ollama pull` stay.

### Models from Hugging Face

`huggingfaceModels` imports models from [Hugging Face](https://huggingface.co), where most fine-tunes are published. Codify downloads each one with the `hf` CLI, so add [huggingface-cli](https://codifycli.com/resources/huggingface-cli), and [huggingface-cli-auth](https://codifycli.com/resources/huggingface-cli-auth) for private and gated repos:

```json
[
  { "type": "huggingface-cli" },
  { "type": "huggingface-cli-auth" },
  {
    "type": "ollama",
    "huggingfaceModels": [
      {
        "repo": "your-name/llama-3.2-support-bot",
        "name": "support-bot",
        "systemPrompt": "You answer questions about our product.",
        "contextLength": 8192
      }
    ]
  }
]
```

Codify looks at the repo's files to work out what it holds:

- **GGUF files** (common in repos named `...-GGUF`): it downloads the one matching `quantization` (`Q4_K_M` when not set) and imports it. When a repo has both GGUF and safetensors weights, the GGUF is used.
- **A full fine-tune in safetensors**: it downloads the weights and converts them with `ollama create`. Set `quantization` to shrink them while converting: `int4` or `int8` on Ollama 0.34.1 and newer (`q4_K_M` or `q8_0` on older versions). Codify picks the type the installed Ollama accepts, so `q8_0` becomes `int8` on a new Ollama. New versions of Ollama quantize safetensors only on macOS (with MLX). On Linux, Codify writes an 8 bit (`q8_0`) GGUF with llama.cpp's converter instead, which needs [uv](https://codifycli.com/resources/uv). Ollama's MLX runner also loads fewer models than its GGUF runner (SmolLM2's tokenizer, for one), so after quantizing on macOS Codify asks the model for one token, and when the MLX runner refuses to load it, converts it with llama.cpp the same way. Ollama converts only some architectures itself, among them Llama, Mistral, Gemma, Phi and Qwen. For the others, Codify converts the weights to GGUF with [llama.cpp](https://github.com/ggml-org/llama.cpp)'s converter, which needs [uv](https://codifycli.com/resources/uv) in your config. The first time, it downloads llama.cpp to `~/.cache/codify/llama.cpp` and PyTorch (a few GB) into uv's cache. A GGUF version of the model, when someone has published one, is a much smaller download.
- **A LoRA adapter** (`adapter_config.json`): it downloads the adapter and the base model named in its config, and stacks them. Set `baseModel` to use an Ollama model (`llama3.2:1b`) or another repo as the base instead.

The model is then available under `name`: `ollama run support-bot` to chat with it, [open-webui](https://codifycli.com/resources/open-webui) to chat in the browser, or `http://localhost:11434/v1` for apps that speak the OpenAI API. Downloads go to `~/.cache/codify/huggingface` and are deleted once Ollama has its own copy.

Changing `systemPrompt` or `contextLength` updates the model without downloading it again. Changing `repo`, `quantization` or `baseModel` imports it again. Codify remembers which repo each model came from in `~/.ollama/codify-huggingface-models.json`.

## Destroying

`codify destroy ollama` asks which models to delete, or whether to remove Ollama itself. Removing Ollama stops the service and uninstalls it. On Linux it also deletes the service, the `ollama` user and the downloaded models in `/usr/share/ollama`.

## Notes

- Models are several gigabytes each, and full fine-tunes in safetensors are often 15 GB or more before conversion. The first apply can take a long time on a slow connection.
- Ollama uses the GPU when it finds one (Apple Silicon, NVIDIA, AMD) and falls back to the CPU, which is much slower.
