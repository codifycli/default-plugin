# git-lfs

Installs [Git LFS](https://git-lfs.com) (Large File Storage), the git extension that stores large files such as images, videos and datasets outside the repository and keeps small pointers in their place.

## How it works

Codify installs `git-lfs` with your package manager (Homebrew on macOS) and runs `git lfs install`, which adds the LFS filters to your global git config. Repositories that use LFS then download their large files on clone and checkout. The resource has no parameters:

```json
[
  { "type": "git-lfs" }
]
```

Destroying the resource runs `git lfs uninstall` to remove the filters and uninstalls the package.

## Notes

- Put `git-lfs` before any [git-repository](../repository/README.md) that uses LFS, so the large files are downloaded during the clone.
