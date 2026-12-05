/**
 * How resources are organized in the registry (codifycli.com/resources and the dashboard).
 *
 * - Every resource has one category and a few search keywords.
 * - Resources that are used together (asdf, asdf-plugin, asdf-install) form a group with its own page at
 *   codifycli.com/resources/groups/<id>. A resource is in at most one group.
 *
 * `src/resources/catalog.test.ts` fails when a resource is missing here. The build writes this into
 * dist/metadata.json (category, group, keywords) and dist/groups.json.
 */

export const CATEGORIES = {
  'package-managers': 'Package managers',
  'languages-runtimes': 'Languages & runtimes',
  'editors-ides': 'Editors & IDEs',
  'ai-tools': 'AI tools',
  'git-github': 'Git & GitHub',
  'shell-files': 'Shell & files',
  'ssh': 'SSH',
  'cloud-infrastructure': 'Cloud & infrastructure',
  'containers-vms': 'Containers & VMs',
  'mobile-development': 'Mobile development',
  'macos-system': 'macOS & system',
  'projects-scripts': 'Projects & scripts',
  'utilities': 'Utilities',
} as const;

export type CategoryId = keyof typeof CATEGORIES;

export interface ResourceGroup {
  /** Shown as the page title */
  name: string;
  /** First paragraph of the group page. Written for someone who has never used the tool. */
  description: string;
  /** Member resource types, in the order they are usually set up. */
  resources: string[];
}

export const GROUPS: Record<string, ResourceGroup> = {
  'asdf': {
    name: 'asdf',
    description: 'asdf is a version manager for programming languages and developer tools. One command line installs and switches between versions of Node.js, Python, Ruby, Go, Terraform and hundreds of other tools, each through a plugin. Instead of running nvm, pyenv and rbenv side by side, you use one tool, and each project pins its versions in a .tool-versions file.',
    resources: ['asdf', 'asdf-plugin', 'asdf-install'],
  },
  'aws': {
    name: 'AWS CLI',
    description: 'The AWS CLI is Amazon\'s command line tool for managing AWS services such as S3, EC2 and Lambda from a terminal or a script. It reads its credentials from named profiles, so you can switch between accounts and roles with one flag.',
    resources: ['aws-cli', 'aws-profile'],
  },
  'claude-code': {
    name: 'Claude Code',
    description: 'Claude Code is Anthropic\'s AI coding assistant for the terminal. It reads your code, edits files and runs commands while you describe what you want in plain language. Its settings, MCP servers and instructions can be set for your user or for a single project.',
    resources: ['claude-code', 'claude-code-project'],
  },
  'cloudflare': {
    name: 'Cloudflare Workers',
    description: 'Cloudflare Workers run JavaScript and TypeScript on Cloudflare\'s network, close to your users, without servers to manage. Wrangler is the command line tool that creates, runs and deploys them.',
    resources: ['wrangler', 'wrangler-auth', 'cloudflare-worker'],
  },
  'codex': {
    name: 'Codex',
    description: 'Codex is OpenAI\'s coding agent. It comes as a command line tool and a desktop app, and it can read your code, make changes and run commands for you. Its settings and instructions can be set for your user or for a single project.',
    resources: ['codex', 'codex-app', 'codex-project'],
  },
  'env-file': {
    name: 'Env files',
    description: 'A .env file holds the environment variables a project reads at startup, such as API keys and database URLs. They are usually kept out of git, so every new machine needs them written again.',
    resources: ['env-file', 'env-files'],
  },
  'git': {
    name: 'Git',
    description: 'Git is the version control system most code lives in. It records every change to a project, so you can go back in time, work on branches and share code through hosts like GitHub. These resources install it, set your identity and clone your repositories.',
    resources: ['git', 'git-lfs', 'git-repository', 'git-repositories', 'wait-github-ssh-key'],
  },
  'github-cli': {
    name: 'GitHub CLI',
    description: 'The GitHub CLI (gh) brings GitHub to the terminal: pull requests, issues, releases, Actions runs and the GitHub API, without opening a browser. It signs in once and can also upload your SSH key to your GitHub account.',
    resources: ['github-cli', 'github-cli-auth', 'github-cli-ssh-key', 'github-cli-alias'],
  },
  'project-install': {
    name: 'Project dependencies',
    description: 'Most projects list their dependencies in a file such as package.json, requirements.txt or Gemfile, and a package manager installs them. These resources run that install for projects you have cloned.',
    resources: ['project-install', 'project-installs'],
  },
  'ssh': {
    name: 'SSH',
    description: 'SSH is how you log into other machines and how Git talks to GitHub and GitLab without a password. It works with a key pair: a private key that stays on your machine and a public key you give to the servers you use.',
    resources: ['ssh-key', 'ssh-add', 'ssh-config'],
  },
  'syncthing': {
    name: 'Syncthing',
    description: 'Syncthing keeps folders in sync between your own devices, directly and without a cloud service in between. Each device runs Syncthing, knows the other devices by ID and shares the folders you pick.',
    resources: ['syncthing', 'syncthing-device', 'syncthing-folder'],
  },
  'tart': {
    name: 'Tart',
    description: 'Tart runs macOS and Linux virtual machines on Apple Silicon Macs using Apple\'s own virtualization framework. VM images are pulled from OCI registries like Docker images, which makes it popular for CI runners and test machines.',
    resources: ['tart', 'tart-vm'],
  },
  'virtualenv': {
    name: 'virtualenv',
    description: 'A Python virtual environment is a folder with its own Python and its own installed packages, so each project can use different package versions without conflicts. virtualenv is the tool that creates them.',
    resources: ['virtualenv', 'virtualenv-project'],
  },
  'vscode': {
    name: 'Visual Studio Code',
    description: 'Visual Studio Code is Microsoft\'s free code editor. Most of what makes it useful for a language, like syntax support, linting and debugging, comes from extensions.',
    resources: ['vscode', 'vscode-extensions'],
  },
};

export interface ResourceCatalogEntry {
  category: CategoryId;
  /** Lowercase search terms that aren't in the type or the description: what the tool is for, languages, other names. */
  keywords: string[];
}

export const RESOURCE_CATALOG: Record<string, ResourceCatalogEntry> = {
  // Package managers
  'homebrew': { category: 'package-managers', keywords: ['brew', 'formulae', 'casks', 'macos'] },
  'macports': { category: 'package-managers', keywords: ['port', 'macos'] },
  'apt': { category: 'package-managers', keywords: ['apt-get', 'debian', 'ubuntu', 'linux'] },
  'dnf': { category: 'package-managers', keywords: ['fedora', 'rhel', 'linux'] },
  'yum': { category: 'package-managers', keywords: ['centos', 'rhel', 'linux'] },
  'snap': { category: 'package-managers', keywords: ['snapcraft', 'ubuntu', 'linux'] },

  // Languages & runtimes
  'nvm': { category: 'languages-runtimes', keywords: ['node', 'nodejs', 'javascript', 'version-manager'] },
  'fnm': { category: 'languages-runtimes', keywords: ['node', 'nodejs', 'javascript', 'version-manager'] },
  'npm': { category: 'languages-runtimes', keywords: ['node', 'javascript', 'global-packages'] },
  'npm-login': { category: 'languages-runtimes', keywords: ['node', 'javascript', 'registry', 'npmrc', 'auth'] },
  'pnpm': { category: 'languages-runtimes', keywords: ['node', 'javascript', 'package-manager'] },
  'pyenv': { category: 'languages-runtimes', keywords: ['python', 'version-manager'] },
  'uv': { category: 'languages-runtimes', keywords: ['python', 'package-manager', 'astral'] },
  'pip': { category: 'languages-runtimes', keywords: ['python', 'packages', 'requirements'] },
  'pip-sync': { category: 'languages-runtimes', keywords: ['python', 'pip-tools', 'requirements'] },
  'venv-project': { category: 'languages-runtimes', keywords: ['python', 'virtual-environment', 'venv'] },
  'virtualenv': { category: 'languages-runtimes', keywords: ['python', 'virtual-environment'] },
  'virtualenv-project': { category: 'languages-runtimes', keywords: ['python', 'virtual-environment'] },
  'rbenv': { category: 'languages-runtimes', keywords: ['ruby', 'version-manager'] },
  'goenv': { category: 'languages-runtimes', keywords: ['go', 'golang', 'version-manager'] },
  'jenv': { category: 'languages-runtimes', keywords: ['java', 'jdk', 'version-manager'] },
  'rust': { category: 'languages-runtimes', keywords: ['rustup', 'cargo', 'toolchain'] },
  'asdf': { category: 'languages-runtimes', keywords: ['version-manager', 'node', 'python', 'ruby', 'go'] },
  'asdf-plugin': { category: 'languages-runtimes', keywords: ['version-manager', 'node', 'python', 'ruby', 'go'] },
  'asdf-install': { category: 'languages-runtimes', keywords: ['version-manager', 'tool-versions'] },

  // Editors & IDEs
  'vscode': { category: 'editors-ides', keywords: ['visual-studio-code', 'editor', 'microsoft'] },
  'vscode-extensions': { category: 'editors-ides', keywords: ['visual-studio-code', 'editor', 'plugins'] },
  'cursor': { category: 'editors-ides', keywords: ['editor', 'ai'] },
  'webstorm': { category: 'editors-ides', keywords: ['jetbrains', 'ide', 'javascript', 'typescript'] },
  'intellij-idea': { category: 'editors-ides', keywords: ['jetbrains', 'ide', 'java', 'kotlin'] },
  'pycharm': { category: 'editors-ides', keywords: ['jetbrains', 'ide', 'python'] },
  'goland': { category: 'editors-ides', keywords: ['jetbrains', 'ide', 'go', 'golang'] },
  'clion': { category: 'editors-ides', keywords: ['jetbrains', 'ide', 'c', 'c++'] },
  'phpstorm': { category: 'editors-ides', keywords: ['jetbrains', 'ide', 'php'] },
  'rider': { category: 'editors-ides', keywords: ['jetbrains', 'ide', 'c#', 'dotnet'] },
  'rubymine': { category: 'editors-ides', keywords: ['jetbrains', 'ide', 'ruby', 'rails'] },
  'rustrover': { category: 'editors-ides', keywords: ['jetbrains', 'ide', 'rust'] },

  // AI tools
  'claude-code': { category: 'ai-tools', keywords: ['anthropic', 'claude', 'agent', 'mcp'] },
  'claude-code-project': { category: 'ai-tools', keywords: ['anthropic', 'claude', 'agent', 'mcp'] },
  'codex': { category: 'ai-tools', keywords: ['openai', 'agent', 'mcp'] },
  'codex-app': { category: 'ai-tools', keywords: ['openai', 'agent', 'desktop'] },
  'codex-project': { category: 'ai-tools', keywords: ['openai', 'agent', 'agents-md'] },
  'openclaw': { category: 'ai-tools', keywords: ['agent', 'assistant', 'chat'] },
  'ollama': { category: 'ai-tools', keywords: ['llm', 'local-models', 'llama'] },

  // Git & GitHub
  'git': { category: 'git-github', keywords: ['version-control', 'gitconfig'] },
  'git-lfs': { category: 'git-github', keywords: ['large-files', 'version-control'] },
  'git-repository': { category: 'git-github', keywords: ['clone', 'repo'] },
  'git-repositories': { category: 'git-github', keywords: ['clone', 'repos'] },
  'wait-github-ssh-key': { category: 'git-github', keywords: ['ssh', 'github'] },
  'github-cli': { category: 'git-github', keywords: ['gh', 'github'] },
  'github-cli-alias': { category: 'git-github', keywords: ['gh', 'github', 'shortcuts'] },
  'github-cli-auth': { category: 'git-github', keywords: ['gh', 'github', 'login'] },
  'github-cli-ssh-key': { category: 'git-github', keywords: ['gh', 'github', 'ssh'] },

  // Shell & files
  'alias': { category: 'shell-files', keywords: ['zsh', 'bash', 'shortcuts'] },
  'aliases': { category: 'shell-files', keywords: ['zsh', 'bash', 'shortcuts'] },
  'path': { category: 'shell-files', keywords: ['zsh', 'bash', 'environment'] },
  'env-var': { category: 'shell-files', keywords: ['environment-variable', 'export', 'zsh', 'bash'] },
  'env-vars': { category: 'shell-files', keywords: ['environment-variables', 'export', 'zsh', 'bash'] },
  'symlink': { category: 'shell-files', keywords: ['link', 'dotfiles'] },
  'symlinks': { category: 'shell-files', keywords: ['link', 'dotfiles'] },
  'file': { category: 'shell-files', keywords: ['dotfiles', 'config'] },
  'remote-file': { category: 'shell-files', keywords: ['download', 'dotfiles'] },
  'env-file': { category: 'shell-files', keywords: ['dotenv', 'secrets'] },
  'env-files': { category: 'shell-files', keywords: ['dotenv', 'secrets'] },

  // SSH
  'ssh-key': { category: 'ssh', keywords: ['ssh-keygen', 'ed25519', 'keys'] },
  'ssh-add': { category: 'ssh', keywords: ['ssh-agent', 'keychain'] },
  'ssh-config': { category: 'ssh', keywords: ['hosts', 'ssh-config-file'] },

  // Cloud & infrastructure
  'aws-cli': { category: 'cloud-infrastructure', keywords: ['aws', 'amazon'] },
  'aws-profile': { category: 'cloud-infrastructure', keywords: ['aws', 'amazon', 'credentials'] },
  'terraform': { category: 'cloud-infrastructure', keywords: ['hashicorp', 'iac', 'tfenv'] },
  'wrangler': { category: 'cloud-infrastructure', keywords: ['cloudflare', 'workers'] },
  'wrangler-auth': { category: 'cloud-infrastructure', keywords: ['cloudflare', 'login'] },
  'cloudflare-worker': { category: 'cloud-infrastructure', keywords: ['cloudflare', 'workers', 'serverless'] },

  // Containers & VMs
  'docker': { category: 'containers-vms', keywords: ['containers', 'docker-desktop'] },
  'tart': { category: 'containers-vms', keywords: ['virtual-machines', 'macos', 'cirrus'] },
  'tart-vm': { category: 'containers-vms', keywords: ['virtual-machines', 'macos', 'cirrus'] },

  // Mobile development
  'android-studio': { category: 'mobile-development', keywords: ['android', 'ide', 'jetbrains'] },
  'android-cli': { category: 'mobile-development', keywords: ['android', 'sdk', 'sdkmanager'] },
  'xcodes': { category: 'mobile-development', keywords: ['xcode', 'ios', 'apple'] },
  'ios-simulators': { category: 'mobile-development', keywords: ['xcode', 'ios', 'simctl'] },

  // macOS & system
  'macos-settings': { category: 'macos-system', keywords: ['defaults', 'dock', 'finder', 'preferences'] },
  'xcode-tools': { category: 'macos-system', keywords: ['command-line-tools', 'xcode-select', 'macos'] },

  // Projects & scripts
  'action': { category: 'projects-scripts', keywords: ['script', 'command', 'custom'] },
  'project-install': { category: 'projects-scripts', keywords: ['dependencies', 'npm-install', 'bundle-install'] },
  'project-installs': { category: 'projects-scripts', keywords: ['dependencies', 'npm-install', 'bundle-install'] },

  // Utilities
  'syncthing': { category: 'utilities', keywords: ['sync', 'files', 'backup'] },
  'syncthing-device': { category: 'utilities', keywords: ['sync', 'files'] },
  'syncthing-folder': { category: 'utilities', keywords: ['sync', 'files'] },
  'pgcli': { category: 'utilities', keywords: ['postgres', 'postgresql', 'sql'] },
};

/** The group a resource belongs to, if any */
export function groupOf(type: string): string | undefined {
  return Object.entries(GROUPS).find(([, group]) => group.resources.includes(type))?.[0];
}
