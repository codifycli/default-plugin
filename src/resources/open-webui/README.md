# open-webui

[Open WebUI](https://openwebui.com) is a browser-based chat app, similar to ChatGPT, that connects to models running locally on your computer via [Ollama](https://codifycli.com/resources/ollama). All conversations, uploads and settings are stored on your computer.

This resource installs Open WebUI and runs it in the background, making the chat accessible at `http://localhost:8080`.

## How it works

Open WebUI is a Python app that requires Python 3.11 or 3.12. Codify installs it using `uv tool install --python 3.12 open-webui`. This way, uv will download the matching Python if you don't have it. If [uv](https://codifycli.com/resources/uv) isn't in the config, Codify adds it.

Then it starts Open WebUI at login and restarts it when it stops:

- macOS: a launchd agent in `~/Library/LaunchAgents/com.codifycli.open-webui.plist`
- Linux: a systemd user service in `~/.config/systemd/user/open-webui.service`
- Linux without systemd (some WSL setups): `open-webui serve` in the background, until the next restart

It listens on `127.0.0.1` only and is not accessible from other machines on your network. It will connect to Ollama at `http://127.0.0.1:11434` and show all models that Ollama has available, including models imported from Hugging Face.

```json
[
  { "type": "ollama", "models": ["llama3.2"] },
  { "type": "open-webui", "port": 8080 }
]
```

Codify waits for the page to answer, which takes a minute or two on the first start while Open WebUI sets itself up and downloads a small model it uses to search your documents. If it doesn't start within 10 minutes, the apply fails and shows the end of the log. Open WebUI runs in `~/.open-webui` and stores its secret key there. The first account you create on the page is the admin. Chats, users and settings are stored in `~/.open-webui`, and the log is in `~/.open-webui/open-webui.log`.

## Destroying

Destroying the resource will stop the service, remove its file, and uninstall Open WebUI with `uv tool uninstall`. Chats and settings in `~/.open-webui` are preserved. Delete this folder to remove them.

## Notes

- On Linux, systemd user services stop when you log out of a server. Run `loginctl enable-linger` to keep Open WebUI running without a login session.
