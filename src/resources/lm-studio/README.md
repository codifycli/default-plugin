# lm-studio

[LM Studio](https://lmstudio.ai) is an app for running AI language models like gpt-oss, Gemma, Llama and Qwen on your own computer. On a Mac it's an app that lets you browse, download and chat with models, and on Apple Silicon it can run models in Apple's MLX format, which are often faster there. The `lms` command does the same from the terminal and serves the loaded models on `http://localhost:1234/v1` using the same API as OpenAI so they can be used in editors, agents and your own code.

Installs LM Studio and its `lms` command, downloads models you list, and can install the desktop app on macOS.

## How it works

Codify runs LM Studio's installer, which installs llmster (LM Studio without the window) and `lms` to `~/.lmstudio`, and adds `~/.lmstudio/bin` to your PATH. On a Mac, with `app: true`, it also installs the desktop app using Homebrew (`lm-studio` cask). The desktop app and `lms` share the same models.

`lms get <model> --yes` downloads each model in `models` using the variant LM Studio recommends for your computer. Models are referenced using LM Studio's model naming convention (`qwen/qwen3-8b`), optionally followed by `@` and a quantization (`qwen/qwen3-8b@q8_0`).

```json
[
  {
    "type": "lm-studio",
    "models": ["qwen/qwen3-8b", "openai/gpt-oss-20b"]
  }
]
```

Start the server and load the model to use it from other apps:

```bash
lms server start
lms load qwen/qwen3-8b --context-length 32768
```

If LM Studio isn't running, `lms` will start it in the background.

## Destroying

Destroying stops LM Studio, removes llmster, `~/.lmstudio/bin` and its PATH line, and the app if it was installed by Codify. It leaves your models and settings in `~/.lmstudio`.

Deleting a model isn't possible with `lms`, so removing it from `models` won't delete it. To delete a model, do it in the app's My Models tab, or from `~/.lmstudio/models`.

## Notes

- The desktop app needs a Mac with Apple Silicon and macOS 14 or newer. On Linux, LM Studio runs without a window, and the app for Linux is an AppImage you download from [lmstudio.ai](https://lmstudio.ai).
- Coding agents need a long context to fit their tools. Load models with `--context-length 32768` or more for [opencode](https://codifycli.com/resources/opencode) and similar agents.
- [ollama](https://codifycli.com/resources/ollama) does the same job from the terminal only, with its own library of models.
