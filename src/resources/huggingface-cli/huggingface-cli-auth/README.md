# huggingface-cli-auth

Some models on [Hugging Face](https://huggingface.co) can only be downloaded after you sign in: your own private repos, your organization's, and gated models like Llama that ask you to accept their terms first.

This resource signs the Hugging Face CLI (`hf`) in to your account, in the browser or with an access token. It needs [huggingface-cli](https://codifycli.com/resources/huggingface-cli). Part of the [Hugging Face CLI group](https://codifycli.com/resources/groups/huggingface-cli).

## How it works

Without a `token`, Codify runs `hf auth login`. hf asks whether to sign in with the browser, where you open a link and enter the code it shows, or by pasting a token.

With a `token`, Codify runs `hf auth login --token`, which needs no browser. Create a token at [huggingface.co/settings/tokens](https://huggingface.co/settings/tokens) (read access is enough to download) and keep it out of the config with a reference to a secret saved on the dashboard:

```json
[
  { "type": "huggingface-cli" },
  {
    "type": "huggingface-cli-auth",
    "token": "${{ secrets.user.HF_TOKEN }}"
  }
]
```

hf saves the login in `~/.cache/huggingface/token`, where other Hugging Face tools (Python's `huggingface_hub`, `transformers`) find it too.

Destroying the resource runs `hf auth logout`, which deletes every token hf saved on this machine.

## Notes

- Signing in doesn't give you access to a gated model by itself. Accept its terms on the model's page on huggingface.co with the same account first.
- An `HF_TOKEN` environment variable takes priority over the saved login.
