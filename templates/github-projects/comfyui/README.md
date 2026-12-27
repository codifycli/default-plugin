ComfyUI is a free and open source application for creating images, video and sound with AI models on your computer. Unlike a subscription-based service, you use your own computer to run the models and all your prompts stay private. You create images by connecting boxes on a page in your browser: one box loads the model, one contains your prompt, another saves the image.

This template installs ComfyUI from source code, with its own Python and the PyTorch build your computer needs, and downloads a first model so you can start making an image right away. It asks you where to install it, and whether you have an NVIDIA graphics card. It can also install Git and GitHub, a code editor and an AI coding agent, if you want to write your own nodes (the boxes).

### Before you apply

- On Linux with an NVIDIA card, install NVIDIA's driver first. `nvidia-smi` prints your card's name when it works.
- With an AMD card on Linux, answer no to the NVIDIA question, then replace PyTorch with [the AMD command from ComfyUI's install guide](https://github.com/Comfy-Org/ComfyUI/blob/master/docs/installation.md#amd-gpus-linux), run with `~/projects/ComfyUI/.venv/bin/python -m pip`.
- A Mac needs Apple silicon (M1 or newer). PyTorch no longer supports Intel Macs.
- Leave about 15 GB of disk space free. Other models take 2 to 20 GB each.

### What it does

1. **Installs Python 3.13**, the version ComfyUI recommends, with uv, a tool that downloads ready-made Pythons. It becomes the `python3` your terminal uses.
   ```bash
   curl -LsSf https://astral.sh/uv/install.sh | sh   # Linux, brew install uv on a Mac
   uv python install --default 3.13
   ```

2. **Downloads ComfyUI** into `~/projects/ComfyUI` (`~` is your home folder).
   ```bash
   git clone https://github.com/Comfy-Org/ComfyUI.git ~/projects/ComfyUI
   ```

3. **Installs ComfyUI's Python packages** into `.venv`, a folder inside ComfyUI that keeps them apart from your other projects. PyTorch, the library that runs the models, is the biggest one. On Linux it comes from PyTorch's own download site, in the version for NVIDIA cards (CUDA) or for the processor.
   ```bash
   cd ~/projects/ComfyUI
   python3 -m venv .venv
   .venv/bin/python -m pip install -r requirements.txt \
     --extra-index-url https://download.pytorch.org/whl/cu130   # /whl/cpu without an NVIDIA card, not used on a Mac
   ```

4. **Downloads a first model** if you asked for one: Stable Diffusion 1.5, a 2.1 GB file from ComfyUI's Hugging Face page. It's released under the CreativeML OpenRAIL-M license, which allows commercial use but forbids some harmful ones. This is the only script in the template, and it's skipped when the file is already there.
   ```bash
   cd ~/projects/ComfyUI
   curl -fL --retry 3 -o models/checkpoints/v1-5-pruned-emaonly-fp16.safetensors \
     https://huggingface.co/Comfy-Org/stable-diffusion-v1-5-archive/resolve/main/v1-5-pruned-emaonly-fp16.safetensors
   ```

5. **Installs extras** if you picked them: VS Code, Cursor or PyCharm, Claude Code or Codex, and [Git with GitHub](https://codifycli.com/templates/codify/github) (your name and email on commits, the GitHub CLI and an SSH key).

Run this to start ComfyUI and open http://127.0.0.1:8188 in your browser. If you have a Linux computer without an NVIDIA card, add `--cpu`.

```bash
cd ~/projects/ComfyUI
.venv/bin/python main.py
```

Download [this example image](https://raw.githubusercontent.com/Comfy-Org/example_workflows/refs/heads/main/text-to-image-workflow.png) and drag it onto the page for a first picture. ComfyUI images remember how they were made, so all the boxes are already there and connected. Just change the prompt and press **Run**.

Custom nodes are Python code from other people that runs with your user account. Only install custom nodes you trust.

### Updating

```bash
cd ~/projects/ComfyUI
git pull
.venv/bin/python -m pip install -r requirements.txt
```

### Uninstalling

`codify uninstall @github-projects/comfyui` asks which Python versions to remove, or whether to remove uv itself, and removes the extras you picked. On a Mac it also offers to remove the Xcode Command Line Tools, so keep them if you use Homebrew or `git`. The `~/projects/ComfyUI` folder is never deleted, so your models and images are safe. Delete it yourself to get the disk space back.
