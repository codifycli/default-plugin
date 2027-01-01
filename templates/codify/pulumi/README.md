Infrastructure as code tools let you describe the servers, databases and networks you need in a file. The tool then creates those resources in your cloud account for you. Instead of clicking through a web console and hoping you remember every step, you can review the file, store it in Git and run it again to get the exact same setup. Pulumi is one of these tools. Its difference is that you write the file in a programming language you may already know, like TypeScript, Python or Go, so you can use loops, functions and your editor's autocomplete.

This template installs Pulumi with your chosen language and the command line tool for your cloud (AWS, Google Cloud or Azure), and logs Pulumi in to a place to keep track of what it created. It can also install a code editor and an AI coding agent.

### What it does

1. **Installs your language.** If you already have a fitting version, it's used. Otherwise nvm installs Node.js LTS for TypeScript, uv installs Python and goenv installs Go. Skipped if you chose None.

2. **Installs the command line tool for your cloud**, if you picked one: the AWS CLI, the Google Cloud CLI (`gcloud`) or the Azure CLI (`az`). Pulumi uses the sign in you make with it, so you only log in once.

3. **Installs Pulumi.** On macOS it uses Homebrew. On Linux, Pulumi's install script puts it in `~/.pulumi/bin` (`~` is your home folder), and Codify adds that folder to your PATH in `~/.zshrc` or `~/.bashrc`:
   ```bash
   brew install pulumi                                            # macOS
   curl -fsSL https://get.pulumi.com | sh -s -- --silent --no-edit-path   # Linux
   echo 'export PATH="$PATH:$HOME/.pulumi/bin"' >> ~/.bashrc
   ```

4. **Logs Pulumi in to its state backend.** Pulumi keeps a record of everything it created, called the state, so the next run knows what to change or delete. With "This computer" the state goes in files under `~/.pulumi` and you need no account:
   ```bash
   pulumi login --local
   ```
   With Pulumi Cloud, `pulumi login` asks for an access token during the apply (create one at app.pulumi.com under Personal access tokens), or you can press Enter and log in in your browser. Your team can then share the same stacks.

5. **Installs VS Code or Cursor**, if you chose one, and **Claude Code or Codex**, if you chose an agent.

### After you apply

Sign in to your cloud first: `aws configure sso` (or `aws configure`), `gcloud auth application-default login`, or `az login`.

Then, in a new terminal, create an empty folder and run `pulumi new` in it. It lets you pick a starter project by cloud and language, such as `aws-typescript` or `gcp-python`. `pulumi preview` shows what would be created, and `pulumi up` creates it after you confirm. If the state is on your computer, `pulumi new` also asks for a passphrase that encrypts your stack's secrets. Set `PULUMI_CONFIG_PASSPHRASE` in your terminal so later commands don't ask again.

### Uninstalling

`codify uninstall @codify/pulumi` logs Pulumi out and uninstalls it, along with the other tools the template installed for you. It doesn't remove anything in your cloud, so run `pulumi destroy` in each project first if you want those resources gone. The `~/.pulumi` folder stays, since with the local backend it's the only record of what Pulumi created.
