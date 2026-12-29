# ollama

[Ollama](https://ollama.com) is a tool for running large language models like Llama, Mistral and Gemma on your own machine. It lets you download models with one command and serve them through a local API, so you can run AI models offline without sending data to a cloud service.

This resource installs Ollama, pulls the models that you list and imports models from Hugging Face, like fine-tunes.

## How it works

On macOS, Ollama is installed via Homebrew and started as a background service using `brew services`. On Linux, Codify runs Ollama's install script, which registers a systemd service. On Linux without systemd (WSL distros with it turned off), Codify starts `ollama serve` in the background when it needs the server, and it needs to be started again after a restart.

All entries in `models` are downloaded using `ollama pull`. Names must come from the [Ollama library](https://ollama.com/library). Append a tag to choose a size:

```json
[
  {
    "type": "ollama",
    "models": ["llama3.2", "qwen2.5-coder:7b"]
  }
]
```

When a model is removed from the list, it is deleted with `ollama rm` on the next apply. Models pulled by hand with `ollama pull` remain untouched.

### Models from Hugging Face

`huggingfaceModels` imports models from [Hugging Face](https://huggingface.co), which is where most fine-tunes are published. Codify downloads each model using the `hf` CLI, so add [huggingface-cli](https://codifycli.com/resources/huggingface-cli) and, for private and gated repos, [huggingface-cli-auth](https://codifycli.com/resources/huggingface-cli-auth):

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

Codify examines the files in the repo to determine what it contains:

- **GGUF files** (common in repos named `...-GGUF`): Codify downloads the one matching `quantization` (`Q4_K_M` when not set) and imports it. When a repo has both GGUF and safetensors weights, the GGUF is used.
- **A full fine-tune in safetensors**: Codify downloads the weights and converts them with `ollama create`. Set `quantization` to shrink them while converting: `int4` or `int8` on Ollama 0.34.1 and newer (`q4_K_M` or `q8_0` on older versions). Codify picks the type the installed Ollama accepts, so `q8_0` becomes `int8` on a new Ollama. New versions of Ollama quantize safetensors only on macOS (with MLX). On Linux, Codify writes an 8 bit (`q8_0`) GGUF with llama.cpp's converter instead, which needs [uv](https://codifycli.com/resources/uv). Ollama's MLX runner also loads fewer models than its GGUF runner (SmolLM2's tokenizer, for one). After quantizing on macOS, Codify asks the model for one token, and when the MLX runner refuses to load it, Codify converts it with llama.cpp the same way. Ollama converts only some architectures itself, among them Llama, Mistral, Gemma, Phi and Qwen. For the others, Codify converts the weights to GGUF with [llama.cpp](https://github.com/ggml-org/llama.cpp)'s converter, which needs [uv](https://codifycli.com/resources/uv) in your config. The first time, it downloads llama.cpp to `~/.cache/codify/llama.cpp` and PyTorch (a few GB) into uv's cache. A GGUF version of the model, when someone has published one, is a much smaller download.
- **A LoRA adapter** (`adapter_config.json`): Codify downloads the adapter and the base model named in its config, and stacks them. Set `baseModel` to use an Ollama model (`llama3.2:1b`) or another repo as the base instead.

The model is then available under `name`: chat with `ollama run support-bot`, chat in the browser with [open-webui](https://codifycli.com/resources/open-webui), or use `http://localhost:11434/v1` for apps that use the OpenAI API. The downloads are in `~/.cache/codify/huggingface` and are deleted once Ollama has its own copy.

You can change `systemPrompt` and `contextLength` without downloading the model again. If you change `repo`, `quantization` or `baseModel`, the model is imported again. Codify remembers the repo a model came from in `~/.ollama/codify-huggingface-models.json`.

## Destroying

Run `codify destroy ollama` to select which models to delete, or to remove Ollama itself. Removing Ollama stops and uninstalls the service. On Linux, it also deletes the service, the `ollama` user and the downloaded models in `/usr/share/ollama`.

## Notes

- Models are several gigabytes each, and full fine-tunes in safetensors are often 15 GB or more before conversion. The first apply can take a long time on a slow connection.
- Ollama uses the GPU when it finds one (Apple Silicon, NVIDIA, AMD) and falls back to the CPU, which is much slower.
