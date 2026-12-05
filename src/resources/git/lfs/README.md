# git-lfs

Git keeps the full history of every file, which makes repositories with large images, videos or datasets slow and huge. [Git LFS](https://git-lfs.com) (Large File Storage) fixes that: it stores the large files on a separate server and keeps small pointers to them in the repository.

This resource installs Git LFS and sets it up for your user. Part of the [Git group](https://codifycli.com/resources/groups/git).

## How it works

Codify installs `git-lfs` with your package manager (Homebrew on macOS) and runs `git lfs install`, which adds the LFS filters to your global git config. Repositories that use LFS then download their large files on clone and checkout. The resource has no parameters:

```json
[
  { "type": "git-lfs" }
]
```

Destroying the resource runs `git lfs uninstall` to remove the filters and uninstalls the package.

## Notes

- Put `git-lfs` before any [git-repository](https://codifycli.com/resources/git-repository) that uses LFS, so the large files are downloaded during the clone.
