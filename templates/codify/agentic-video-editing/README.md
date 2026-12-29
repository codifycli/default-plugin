Claude Code is Anthropic's AI assistant for the terminal. It reads files and runs commands so you can describe what you want in plain language. Video editing is a good fit because the most capable editing tools are command line programs: ffmpeg cuts, joins and converts almost any video, and whisper.cpp turns speech into text with timestamps, which is how you find where to cut or make captions.

This template installs the tools, configures Claude Code with instructions on how to use them, and grants permission to run them without asking each time. It asks you which desktop apps to use to watch the results (on a Mac), which speech model to download, and whether and where to set up a Remotion starter project.

### What it does

1. **Installs the media tools.** Besides ffmpeg and whisper.cpp there's ImageMagick for images and title cards, SoX for cleaning up audio, and MediaInfo and ExifTool to look inside files. On a Mac they come from Homebrew, along with the desktop apps you picked (VLC by default):
   ```bash
   brew install ffmpeg whisper.cpp imagemagick sox media-info exiftool
   brew install --cask vlc
   ```
   On Debian or Ubuntu they come from apt. apt has no whisper.cpp, so on Linux you build it yourself. A message at the end of the apply says how.
   ```bash
   sudo apt-get install -y ffmpeg imagemagick sox mediainfo libimage-exiftool-perl curl
   ```

2. **Installs Python 3.14 and three Python tools** with uv, a tool that installs Python and keeps each tool in its own environment. PySceneDetect finds where one shot ends and the next begins, auto-editor cuts out silences, and yt-dlp downloads videos from websites. uv itself comes from Homebrew on a Mac and from Astral's install script on Linux.
   ```bash
   uv python install 3.14 --default
   uv tool install scenedetect
   uv tool install auto-editor
   uv tool install yt-dlp
   ```

3. **Installs Node.js** with nvm. Remotion needs Node.js 20.19 or newer on 20, 22.13 or newer on 22, or 24 and up, so Codify keeps the version you already have when it fits. Otherwise it installs the newest LTS release and makes it the default.

4. **Downloads the speech model** into `~/.whisper` (`~` is your home folder), unless you chose None. `base.en` is about 140 MB, `small.en` about 470 MB, and the bigger ones transcribe better but run slower. Skipped if the file is already there.
   ```bash
   mkdir -p ~/.whisper
   curl -fL -o ~/.whisper/ggml-base.en.bin https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.en.bin
   ```

5. **Sets up a Remotion project** if you said yes. Remotion makes videos from code written in React, which is handy for title cards and videos built from data. Codify downloads Remotion's hello world starter and installs its packages.
   ```bash
   git clone https://github.com/remotion-dev/template-helloworld.git ~/videos/remotion-studio
   cd ~/videos/remotion-studio && npm install
   ```

6. **Installs Claude Code** with Anthropic's installer, which puts `claude` in `~/.local/bin`.
   ```bash
   curl -fsSL https://claude.ai/install.sh | bash
   ```
   It then writes editing rules to `~/.claude/CLAUDE.md`, the instructions Claude Code reads at the start of every session. This replaces whatever that file held, so copy yours first if you have one. The rules tell it never to overwrite source footage and to write results to a new file, inspect a file with `ffprobe` before editing, cut with `-c copy` when it can, deliver H.264 with AAC audio, use whisper.cpp transcripts to pick cut points, and render a short preview before the full video.

   Last, it adds these rules to `~/.claude/settings.json` and leaves the rest of the file alone. Claude Code can then run the media tools without asking you each time, and `rm -rf` is blocked. ffmpeg can still overwrite files when told to, so keep your footage backed up and give it copies to work on.
   ```json
   "permissions": {
     "allow": ["Bash(ffprobe *)", "Bash(ffmpeg *)", "Bash(mediainfo *)", "Bash(exiftool *)", "Bash(whisper-cli *)",
               "Bash(auto-editor *)", "Bash(scenedetect *)", "Bash(magick *)", "Bash(sox *)"],
     "deny": ["Bash(rm -rf *)"]
   }
   ```

Run `claude` once to sign in, then run it in a folder of footage and ask it to make an edit.

### Uninstalling

Run `codify uninstall @codify/agentic-video-editing` to remove Claude Code, the `CLAUDE.md` it wrote and the permission rules above. You'll be asked which Homebrew apps and formulae to remove (or Homebrew itself), which Python tools and versions to remove (or uv), which Node.js versions to remove (or nvm), and on Linux which apt packages. Your past Claude Code sessions and sign-in remain. The speech model in `~/.whisper` also remains. Codify never deletes the Remotion project, and it reports an error in the uninstall while it's there, so delete `~/videos/remotion-studio` yourself.
