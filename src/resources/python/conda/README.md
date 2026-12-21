# conda

conda installs packages and keeps them in separate environments, so two projects can use different versions of Python, NumPy or PyTorch on the same computer. It's popular in data science and machine learning because its packages come prebuilt and aren't limited to Python: CUDA libraries, compilers, R and command line tools like `samtools` install the same way.

This resource installs conda with [Miniforge](https://github.com/conda-forge/miniforge), the small installer from the conda-forge community, sets up your shell so `conda activate` works, and creates the environments you list.

## How it works

On macOS and Linux, Codify downloads the newest Miniforge installer, runs it without questions and installs conda into `~/miniforge3`. It then runs `conda init` for your shell (zsh, bash or fish), which adds a marked block to your startup file. If you already have conda from Miniforge, Miniconda, Anaconda or Homebrew, Codify uses that one.

Miniforge gets its packages from conda-forge, a free community channel. Anaconda's own `defaults` channel, which larger companies need a paid license for, isn't used.

```json
[
  {
    "type": "conda",
    "autoActivateBase": false,
    "environments": [
      { "name": "ml", "packages": ["python=3.13", "pytorch", "jupyterlab"] },
      { "name": "genomics", "packages": ["samtools", "bwa"], "channels": ["bioconda"] }
    ]
  }
]
```

Each environment is created with `conda create`. Run `conda activate ml` to switch to it and `conda deactivate` to leave.

Packages can have a version, written the way conda does: `python=3.13` is any 3.13 release, `numpy==2.1.0` is that exact one, and `numpy>=2` is 2.0 or newer. When you add a package or ask for a version that isn't installed, Codify runs `conda install` in the environment. A package you take off the list stays installed, and so does anything you added yourself. Use `conda remove` for those.

`channels` are searched before conda-forge while Codify installs. They aren't saved, so add `--channel bioconda` when you install something from there by hand.

conda normally starts every terminal in its `base` environment and shows `(base)` in the prompt. Set `autoActivateBase` to `false` to keep your normal terminal until you activate an environment.

## Destroying

`codify destroy conda` asks which environments to remove. Removing conda itself deletes `~/miniforge3` with every environment in it, including the ones you made by hand, and takes the `conda init` block out of your startup file. Notebooks and code are safe unless you saved them inside that folder. `~/.condarc`, your conda settings, is kept.

If conda came from somewhere else (Anaconda, Miniconda, Homebrew), it's left in place.

## Notes

- With an NVIDIA card on Linux, `pytorch` from conda-forge installs the CUDA build. conda looks at your driver to choose, so install the driver first. On a Mac with Apple silicon, PyTorch can use the built-in GPU.
- Environments can take several gigabytes. `conda clean --all` deletes the downloads conda keeps around.
- For a Python project that only needs packages from PyPI, [uv](https://codifycli.com/resources/uv) is faster and smaller.
