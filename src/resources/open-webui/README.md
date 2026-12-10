# open-webui

[Open WebUI](https://openwebui.com) is a chat app that runs in your browser and looks a lot like ChatGPT, but talks to models running on your own machine through [Ollama](https://codifycli.com/resources/ollama). Conversations, uploads and settings stay on your computer.

This resource installs Open WebUI and keeps it running in the background, so the chat is always at `http://localhost:8080`.

## How it works

Open WebUI is a Python app that needs Python 3.11 or 3.12. Codify installs it with `uv tool install --python 3.12 open-webui`, so uv downloads a matching Python when you don't have one. Codify adds [uv](https://codifycli.com/resources/uv) to the config when it isn't there.

It then starts Open WebUI at login and restarts it when it stops:

- macOS: a launchd agent in `~/Library/LaunchAgents/com.codifycli.open-webui.plist`
- Linux: a systemd user service in `~/.config/systemd/user/open-webui.service`
- Linux without systemd (some WSL setups): `open-webui serve` in the background, until the next restart

It listens on `127.0.0.1` only, so other machines on your network can't reach it. It connects to Ollama at `http://127.0.0.1:11434` and lists every model Ollama has, including the ones you imported from Hugging Face.

```json
[
  { "type": "ollama", "models": ["llama3.2"] },
  { "type": "open-webui", "port": 8080 }
]
```

Codify waits until the page answers, which takes a minute or two on the first start while Open WebUI sets itself up and downloads a small model it uses to search your documents. If it doesn't start within 10 minutes, the apply fails and shows the end of the log. Open WebUI runs in `~/.open-webui` and keeps its secret key there. The first account you create on the page becomes the admin. Chats, users and settings are kept in `~/.open-webui`, and the log is in `~/.open-webui/open-webui.log`.

## Destroying

Destroying the resource stops the service, removes its file and uninstalls Open WebUI with `uv tool uninstall`. Your chats and settings in `~/.open-webui` are kept. Delete that folder to remove them.

## Notes

- On Linux, systemd user services stop when you log out of a server. Run `loginctl enable-linger` to keep Open WebUI running without a login session.
