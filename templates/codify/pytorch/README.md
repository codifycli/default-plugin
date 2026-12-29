PyTorch is the Python library used to build most AI models. It lets you train your own models, and run or fine-tune other people's published models. Installing it is hard, because each kind of graphics card needs a different build, and installing the wrong one either fails or silently runs on the processor, many times slower.

This template uses conda to install PyTorch, which manages Python and packages for each project in separate environments. It detects your computer and installs the CUDA build on Linux if you have an NVIDIA card, or a build that uses the GPU in a Mac with Apple silicon. It also installs JupyterLab for notebooks and a script to train a first model. It can install the Hugging Face libraries, Git and GitHub, a code editor, an AI coding agent and a browser.

### Before you apply

On Linux with an NVIDIA card, first install NVIDIA's driver. If `nvidia-smi` prints your card's name, the driver works. Otherwise, conda installs the processor version. Keep a few gigabytes of disk space free, or around 10 GB with an NVIDIA card.

### What it does

1. **Install conda** into `~/miniforge3` (`~` is your home folder), using Miniforge, the free installer from the conda-forge community. `conda init` adds a few lines to your terminal's startup file (`~/.zshrc` or `~/.bashrc`) so the `conda` command works. New terminals keep their normal prompt, because Codify turns off conda's habit of starting in its `base` environment.
   ```bash
   curl -LO https://github.com/conda-forge/miniforge/releases/latest/download/Miniforge3-$(uname)-$(uname -m).sh
   bash Miniforge3-$(uname)-$(uname -m).sh -b -p ~/miniforge3
   ~/miniforge3/bin/conda init zsh
   ~/miniforge3/bin/conda config --set auto_activate false
   ```

2. **Create the environment**, called `ml` unless you chose another name, with Python 3.13, PyTorch, JupyterLab, pandas, matplotlib and scikit-learn. If you said yes to Hugging Face, `transformers`, `datasets` and `accelerate` go in too. This is the long step.
   ```bash
   conda create --name ml python=3.13 pytorch torchvision jupyterlab ipykernel \
     pandas matplotlib scikit-learn transformers datasets accelerate
   ```

3. **Write `first_model.py`** in `~/projects/machine-learning`. When you run it, it prints whether PyTorch found your graphics card, then learns the line y = 3x + 2 from noisy points in a few seconds. If you already have a file with that name, it's left alone.
   ```bash
   conda activate ml
   python ~/projects/machine-learning/first_model.py
   ```

4. **Install your code editor**, if you picked one. VS Code and Cursor get the Python and Jupyter extensions so they can open notebooks. Zed and PyCharm are installed as they are.
   ```bash
   code --install-extension ms-python.python
   code --install-extension ms-toolsai.jupyter
   ```

5. **Install Claude Code**, unless you chose Codex or None. Both are AI agents that run in your terminal, read your code and make changes for you.
   ```bash
   curl -fsSL https://claude.ai/install.sh | bash        # Claude Code
   curl -fsSL https://chatgpt.com/codex/install.sh | sh  # Codex
   ```

6. **Set up Git and GitHub** if you asked for it, with the [GitHub template](https://codifycli.com/templates/codify/github): your name and email on commits, the GitHub CLI and an SSH key. A browser is installed if you picked one.

7. **Add two shortcuts** to your startup file, if you wanted them. `mlenv` goes to your projects folder and turns the environment on, and `mllab` also starts JupyterLab.
   ```bash
   alias mlenv='cd ~/projects/machine-learning && conda activate ml'
   alias mllab='cd ~/projects/machine-learning && conda activate ml && jupyter lab'
   ```

### Uninstalling

You can run `codify uninstall @codify/pytorch` to be asked which conda environments to remove, or whether to remove conda itself. If you remove conda, it deletes `~/miniforge3` and all environments in it, including any you created yourself. It also deletes `first_model.py`, and the editor, AI agent, browser and shortcuts you chose. It doesn't delete anything else in `~/projects/machine-learning`, and it doesn't delete models downloaded by Hugging Face to `~/.cache/huggingface`.
