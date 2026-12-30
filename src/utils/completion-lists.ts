/**
 * Fixed suggestions shared by several completion files, most used first. Values that a public list has (packages,
 * versions, regions...) are fetched instead: these are for fields where people pick from a handful of common answers.
 */

/** Folders that tools ask you to put on your PATH. */
export const PATH_DIRECTORIES = [
  '~/.local/bin', '~/bin', '~/go/bin', '~/.cargo/bin', '~/.bun/bin', '~/.deno/bin', '~/.npm-global/bin', '~/.yarn/bin',
  '~/.composer/vendor/bin', '~/.dotnet/tools', '~/.krew/bin', '~/.pub-cache/bin', '~/.poetry/bin', '/usr/local/bin',
  '/usr/local/sbin', '/opt/homebrew/bin', '/opt/homebrew/sbin', '/usr/local/go/bin',
  '~/Library/Android/sdk/platform-tools', '~/Android/Sdk/platform-tools',
];

/** Variables people export in their shell. */
export const SHELL_VARIABLES = [
  'EDITOR', 'VISUAL', 'PAGER', 'LANG', 'LC_ALL', 'JAVA_HOME', 'ANDROID_HOME', 'GOPATH', 'GOBIN', 'GOPRIVATE',
  'NODE_ENV', 'NODE_OPTIONS', 'NODE_EXTRA_CA_CERTS', 'NPM_CONFIG_PREFIX', 'PNPM_HOME', 'BUN_INSTALL', 'DENO_INSTALL',
  'PYTHONPATH', 'PYTHONDONTWRITEBYTECODE', 'PIP_REQUIRE_VIRTUALENV', 'VIRTUAL_ENV_DISABLE_PROMPT', 'CARGO_HOME',
  'RUSTUP_HOME', 'AWS_PROFILE', 'AWS_REGION', 'GOOGLE_CLOUD_PROJECT', 'KUBECONFIG', 'DOCKER_HOST', 'COMPOSE_PROFILES',
  'OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'GEMINI_API_KEY', 'OPENROUTER_API_KEY', 'GITHUB_TOKEN', 'GH_TOKEN', 'NPM_TOKEN',
  'HF_TOKEN', 'HOMEBREW_NO_ANALYTICS', 'HOMEBREW_NO_AUTO_UPDATE', 'XDG_CONFIG_HOME', 'XDG_DATA_HOME', 'HTTP_PROXY',
  'HTTPS_PROXY', 'NO_PROXY', 'SSH_AUTH_SOCK', 'GPG_TTY', 'BROWSER', 'TERM', 'HISTSIZE', 'LESS', 'BAT_THEME',
  'DO_NOT_TRACK',
];

/** Variables found in most projects' .env files. */
export const ENV_FILE_VARIABLES = [
  'DATABASE_URL', 'NODE_ENV', 'PORT', 'HOST', 'API_KEY', 'API_URL', 'BASE_URL', 'SECRET_KEY', 'JWT_SECRET',
  'SESSION_SECRET', 'REDIS_URL', 'DEBUG', 'LOG_LEVEL', 'POSTGRES_USER', 'POSTGRES_PASSWORD', 'POSTGRES_DB', 'DB_HOST',
  'DB_PORT', 'DB_USER', 'DB_PASSWORD', 'DB_NAME', 'MONGODB_URI', 'OPENAI_API_KEY', 'ANTHROPIC_API_KEY',
  'GEMINI_API_KEY', 'SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'NEXT_PUBLIC_SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_ANON_KEY', 'NEXT_PUBLIC_APP_URL', 'NEXTAUTH_URL', 'NEXTAUTH_SECRET', 'AUTH_SECRET',
  'STRIPE_SECRET_KEY', 'STRIPE_PUBLISHABLE_KEY', 'STRIPE_WEBHOOK_SECRET', 'AWS_ACCESS_KEY_ID',
  'AWS_SECRET_ACCESS_KEY', 'AWS_REGION', 'S3_BUCKET', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GITHUB_CLIENT_ID',
  'GITHUB_CLIENT_SECRET', 'SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASSWORD', 'RESEND_API_KEY', 'SENDGRID_API_KEY',
  'SENTRY_DSN', 'CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_API_TOKEN',
];

export const ENV_FILE_NAMES = [
  '.env', '.env.local', '.env.development', '.env.development.local', '.env.test', '.env.staging', '.env.production',
  '.env.production.local', '.dev.vars', '.envrc',
];

/** Short names people give their most typed commands, and the commands (same order). */
const COMMON_ALIASES: Array<[name: string, command: string]> = [
  ['gs', 'git status'], ['ll', 'ls -lah'], ['ga', 'git add'], ['gc', 'git commit'], ['gp', 'git push'],
  ['gl', 'git pull'], ['gd', 'git diff'], ['gco', 'git checkout'], ['gb', 'git branch'],
  ['glog', 'git log --oneline --graph --decorate'], ['la', 'ls -A'], ['..', 'cd ..'], ['...', 'cd ../..'],
  ['k', 'kubectl'], ['d', 'docker'], ['dc', 'docker compose'], ['dcu', 'docker compose up -d'],
  ['dcd', 'docker compose down'], ['tf', 'terraform'], ['v', 'nvim'], ['vim', 'nvim'], ['cat', 'bat'],
  ['ls', 'eza'], ['grep', 'grep --color=auto'], ['py', 'python3'], ['c', 'clear'], ['reload', 'exec $SHELL'],
  ['ports', 'lsof -i -P -n | grep LISTEN'], ['nr', 'npm run'], ['p', 'pnpm'], ['lg', 'lazygit'],
];

export const ALIAS_NAMES = COMMON_ALIASES.map(([name]) => name);
export const ALIAS_COMMANDS = [...new Set(COMMON_ALIASES.map(([, command]) => command))];

export const SSH_PRIVATE_KEYS = ['~/.ssh/id_ed25519', '~/.ssh/id_rsa', '~/.ssh/id_ecdsa', '~/.ssh/id_ed25519_sk'];
export const SSH_PUBLIC_KEYS = SSH_PRIVATE_KEYS.map((key) => `${key}.pub`);

/** Folders static site generators and bundlers build into. */
export const BUILD_DIRECTORIES = ['dist', 'build', 'out', 'public', '_site', 'dist/client', '.output/public', '.next'];

export const BUILD_COMMANDS = [
  'npm run build', 'pnpm build', 'yarn build', 'bun run build', 'npx astro build', 'npx vite build', 'npx next build',
  'hugo --minify', 'bundle exec jekyll build', 'mkdocs build',
];

export const INSTALL_ARGUMENTS = [
  '--frozen-lockfile', '--prefer-offline', '--ignore-scripts', '--no-audit', '--no-fund', '--legacy-peer-deps',
  '--production', '--no-optional',
];

export const VIRTUAL_ENVIRONMENTS = ['.venv', 'venv', 'env'];

export const REQUIREMENTS_FILES = [
  'requirements.txt', 'requirements-dev.txt', 'dev-requirements.txt', 'requirements/dev.txt', 'requirements-test.txt',
  'constraints.txt',
];

export const JVM_MAX_HEAP_SIZES = ['4096m', '2048m', '3072m', '6144m', '8192m', '12288m', '16384m'];
export const JVM_MIN_HEAP_SIZES = ['512m', '256m', '1024m', '2048m', '4096m'];

export const VM_USER_NAMES = ['dev', 'admin', 'ubuntu', 'debian', 'fedora'];

/** Well known MCP servers: what people call them, and where the hosted ones listen. */
export const MCP_SERVER_NAMES = [
  'github', 'playwright', 'context7', 'filesystem', 'figma', 'linear', 'notion', 'sentry', 'supabase', 'postgres',
  'memory', 'sequential-thinking', 'fetch', 'git', 'time', 'chrome-devtools', 'atlassian', 'stripe', 'vercel',
  'cloudflare', 'slack', 'huggingface', 'deepwiki',
];

export const MCP_SERVER_URLS = [
  'https://api.githubcopilot.com/mcp/', 'https://mcp.context7.com/mcp', 'https://mcp.linear.app/mcp',
  'https://mcp.notion.com/mcp', 'https://mcp.figma.com/mcp', 'https://mcp.sentry.dev/mcp',
  'https://mcp.supabase.com/mcp', 'https://mcp.stripe.com', 'https://mcp.vercel.com',
  'https://mcp.deepwiki.com/mcp', 'https://huggingface.co/mcp', 'https://docs.mcp.cloudflare.com/mcp',
];

export const MCP_SERVER_COMMANDS = ['npx', 'uvx', 'node', 'python3', 'docker', 'bunx', 'pnpm', 'deno'];

export const MCP_SERVER_ARGUMENTS = [
  '-y', '@playwright/mcp@latest', '@upstash/context7-mcp@latest', 'chrome-devtools-mcp@latest',
  '@modelcontextprotocol/server-filesystem', '@modelcontextprotocol/server-memory',
  '@modelcontextprotocol/server-sequential-thinking', '@modelcontextprotocol/server-everything',
  'mcp-server-fetch', 'mcp-server-git', 'mcp-server-time', 'run', '-i', '--rm',
];

/** Variables that hold the token of an MCP server. */
export const MCP_TOKEN_VARIABLES = [
  'GITHUB_PERSONAL_ACCESS_TOKEN', 'GITHUB_TOKEN', 'LINEAR_API_KEY', 'NOTION_TOKEN', 'FIGMA_API_KEY',
  'SENTRY_AUTH_TOKEN', 'SUPABASE_ACCESS_TOKEN', 'STRIPE_SECRET_KEY', 'CONTEXT7_API_KEY', 'HF_TOKEN',
];

export const MYSQL_HOSTS = ['localhost', '%', '127.0.0.1', '192.168.%', '10.%', '172.17.%'];
