# conda

conda is a package manager that installs packages into separate environments, allowing different projects to use different versions of Python, NumPy or PyTorch on the same computer. It is popular in data science and machine learning, as it provides prebuilt packages and supports installing CUDA libraries, compilers, R and command line tools like `samtools` as well as Python packages.

This resource installs conda from the conda-forge community's [Miniforge](https://github.com/conda-forge/miniforge) installer, configures your shell to use `conda activate`, and creates your listed environments.

## How it works

On Linux and macOS, Codify downloads the latest Miniforge installer, runs it without questions and installs conda into `~/miniforge3`. Then it runs `conda init` for your shell (bash, zsh or fish), which adds a marked block to your startup file. If conda is already installed (from Miniconda, Anaconda, Miniforge or Homebrew), Codify will use that.

Miniforge uses the free community channel conda-forge for packages. It doesn't use the `defaults` channel from Anaconda that requires a paid license for larger companies.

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

The environments are created with `conda create`. Use `conda activate ml` to enter the environment and `conda deactivate` to leave it.

Packages can specify versions in conda's format: `python=3.13` means any 3.13 release, `numpy==2.1.0` means that exact release, and `numpy>=2` means 2.0 or newer. If you add a package or request a version that isn't installed, Codify will run `conda install` in the environment. Removing a package from the list will not remove it from the environment, and neither will packages you've added yourself. Remove those with `conda remove`.

When Codify installs something, `channels` are searched before conda-forge. These are not saved, so if you want to install something from bioconda by hand, you'll need to add `--channel bioconda`.

By default, conda will start every terminal in its `base` environment, displaying `(base)` in the prompt. Setting `autoActivateBase` to `false` will keep your normal terminal until you activate an environment.

## Destroying

Use `codify destroy conda` to choose which environments to remove. Removing conda itself removes `~/miniforge3` and all environments inside it, including any you created by hand, and removes the `conda init` block from your startup file. Code and notebooks are safe unless you saved them inside that folder. Conda settings are kept in `~/.condarc`.

Conda installed via Anaconda, Miniconda, or Homebrew is left in place.

## Notes

- With an NVIDIA card on Linux, `pytorch` from conda-forge installs the CUDA build. conda looks at your driver to choose, so install the driver first. On a Mac with Apple silicon, PyTorch can use the built-in GPU.
- Environments can take several gigabytes. `conda clean --all` deletes the downloads conda keeps around.
- For a Python project that only needs packages from PyPI, [uv](https://codifycli.com/resources/uv) is faster and smaller.
