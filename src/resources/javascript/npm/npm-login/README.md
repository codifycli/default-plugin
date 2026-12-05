# npm-login

Saves an npm auth token in `~/.npmrc`, optionally mapping a package scope to a private registry. Use it for npmjs.com tokens, GitHub Packages, GitLab and other npm-compatible registries.

## How it works

Codify writes the token for the registry, and the scope mapping when `scope` is set, to `~/.npmrc`:

```ini
//registry.npmjs.org/:_authToken=npm_xxxxxxxx
@myorg:registry=https://npm.pkg.github.com/
//npm.pkg.github.com/:_authToken=ghp_xxxxxxxx
```

`registry` defaults to `https://registry.npmjs.org/`. Add one `npm-login` per registry:

```json
[
  {
    "type": "npm-login",
    "authToken": "${{ secrets.user.NPM_TOKEN }}"
  },
  {
    "type": "npm-login",
    "authToken": "${{ secrets.user.GITHUB_PACKAGES_TOKEN }}",
    "scope": "@myorg",
    "registry": "https://npm.pkg.github.com/"
  }
]
```

Changing the token or the scope updates the existing lines in place. Destroying the resource removes them and leaves the rest of `~/.npmrc` alone.

## Notes

- Tokens are sensitive. Keep them out of the config file by saving them in the dashboard and referencing them with `${{ secrets.user.NAME }}`, or by asking for them with a `sensitive` variable.
- Create an npmjs.com token at `https://www.npmjs.com/settings/<username>/tokens`. For GitHub Packages, use a personal access token with the `read:packages` scope.
- `scope` must start with `@`.
