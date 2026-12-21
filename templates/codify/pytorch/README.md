PyTorch is the Python library that most AI models are built with. You use it to train your own models, and to run or fine-tune the ones other people publish. The hard part is installing it: there's a different build for each kind of graphics card, and a wrong one either fails or quietly runs on the processor, many times slower.

This template installs PyTorch with conda, a tool that keeps each project's Python and packages in a separate environment. conda checks your computer and picks the build that fits: CUDA for an NVIDIA card on Linux, or a build that uses the GPU in a Mac with Apple silicon. You also get JupyterLab for notebooks and a short script that trains a first model. It can add the Hugging Face libraries, Git and GitHub, a code editor, an AI coding agent and a browser.

### Before you apply

On Linux with an NVIDIA card, install NVIDIA's driver first. `nvidia-smi` prints your card's name when it works. Without the driver, conda installs the version for the processor. Leave a few gigabytes of disk space free, or around 10 GB with an NVIDIA card.

### What it does

1. **Installs conda** into `~/miniforge3` (`~` is your home folder), using Miniforge, the free installer from the conda-forge community. `conda init` adds a few lines to your terminal's startup file (`~/.zshrc` or `~/.bashrc`) so the `conda` command works. New terminals keep their normal prompt, because Codify turns off conda's habit of starting in its `base` environment.
   ```bash
   curl -LO https://github.com/conda-forge/miniforge/releases/latest/download/Miniforge3-$(uname)-$(uname -m).sh
   bash Miniforge3-$(uname)-$(uname -m).sh -b -p ~/miniforge3
   ~/miniforge3/bin/conda init zsh
   ~/miniforge3/bin/conda config --set auto_activate false
   ```

2. **Creates the environment**, called `ml` unless you chose another name, with Python 3.13, PyTorch, JupyterLab, pandas, matplotlib and scikit-learn. If you said yes to Hugging Face, `transformers`, `datasets` and `accelerate` go in too. This is the long step.
   ```bash
   conda create --name ml python=3.13 pytorch torchvision jupyterlab ipykernel \
     pandas matplotlib scikit-learn transformers datasets accelerate
   ```

3. **Writes `first_model.py`** in `~/projects/machine-learning`. It prints whether PyTorch found your graphics card, then learns the line y = 3x + 2 from noisy points in a few seconds. If you already have a file with that name, it's left alone.
   ```bash
   conda activate ml
   python ~/projects/machine-learning/first_model.py
   ```

4. **Installs your code editor**, if you picked one. VS Code and Cursor get the Python and Jupyter extensions so they can open notebooks. Zed and PyCharm are installed as they are.
   ```bash
   code --install-extension ms-python.python
   code --install-extension ms-toolsai.jupyter
   ```

5. **Installs Claude Code**, unless you chose Codex or None. Both are AI agents that run in your terminal, read your code and make changes for you.
   ```bash
   curl -fsSL https://claude.ai/install.sh | bash        # Claude Code
   curl -fsSL https://chatgpt.com/codex/install.sh | sh  # Codex
   ```

6. **Sets up Git and GitHub** if you asked for it, with the [GitHub template](https://codifycli.com/templates/codify/github): your name and email on commits, the GitHub CLI and an SSH key. A browser is installed if you picked one.

7. **Adds two shortcuts** to your startup file, if you wanted them. `mlenv` goes to your projects folder and turns the environment on, and `mllab` also starts JupyterLab.
   ```bash
   alias mlenv='cd ~/projects/machine-learning && conda activate ml'
   alias mllab='cd ~/projects/machine-learning && conda activate ml && jupyter lab'
   ```

### Uninstalling

`codify uninstall @codify/pytorch` asks which conda environments to remove, or whether to remove conda itself. Removing conda deletes `~/miniforge3` with every environment in it, also the ones you made yourself. It deletes `first_model.py` too, along with the editor, AI agent, browser and shortcuts you picked. Everything else in `~/projects/machine-learning` stays, and so do models that Hugging Face downloaded to `~/.cache/huggingface`.
