# lm-studio

[LM Studio](https://lmstudio.ai) runs AI language models on your own computer, like Qwen, Llama, Gemma and gpt-oss. On a Mac it comes as an app where you browse models, download them and chat with them, and on Apple Silicon it can run models in Apple's MLX format, which are often faster there. Its `lms` command does the same from the terminal, and it serves the loaded models on `http://localhost:1234/v1` with the same API as OpenAI, so editors, agents and your own code can use them.

This resource installs LM Studio and its `lms` command, downloads the models you list, and on macOS can add the desktop app.

## How it works

Codify runs LM Studio's installer, which puts llmster (LM Studio without the window) and `lms` in `~/.lmstudio`, and adds `~/.lmstudio/bin` to your PATH. With `app: true` on a Mac, it also installs the desktop app with Homebrew (`lm-studio` cask). The app and `lms` share the same models.

Each model in `models` is downloaded with `lms get <model> --yes`, which picks the variant LM Studio recommends for your computer. Name a model the way LM Studio does (`qwen/qwen3-8b`), and add `@` and a quantization to pick a file (`qwen/qwen3-8b@q8_0`).

```json
[
  {
    "type": "lm-studio",
    "models": ["qwen/qwen3-8b", "openai/gpt-oss-20b"]
  }
]
```

To use a model from other apps, start the server and load the model:

```bash
lms server start
lms load qwen/qwen3-8b --context-length 32768
```

`lms` starts LM Studio in the background by itself when it isn't running.

## Destroying

Destroying stops LM Studio, removes llmster, `~/.lmstudio/bin` and its PATH line, and the app when Codify installed it. Your models and settings stay in `~/.lmstudio`.

Removing a model from `models` doesn't delete it, because `lms` has no command for that. Delete it in the app's My Models tab, or from `~/.lmstudio/models`.

## Notes

- The desktop app needs a Mac with Apple Silicon and macOS 14 or newer. On Linux, LM Studio runs without a window; the app for Linux is an AppImage you download from [lmstudio.ai](https://lmstudio.ai).
- Coding agents need a long context to fit their tools. Load models with `--context-length 32768` or more for [opencode](https://codifycli.com/resources/opencode) and similar agents.
- [ollama](https://codifycli.com/resources/ollama) does the same job from the terminal only, with its own library of models.
