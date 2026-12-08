import { Shell } from '@codifycli/plugin-core';

/** The yes/no options of shell-tweaks, in the order their code is written to the block. */
export const TWEAK_OPTIONS = [
  'betterHistory',
  'historySearch',
  'smartCompletion',
  'showPath',
  'showGitBranch',
  'showExitStatus',
] as const;

export type TweakOption = typeof TWEAK_OPTIONS[number];

export type TweakSelection = Partial<Record<TweakOption, boolean>>;

/** Options that change the prompt. They are written as one prompt and skipped when another tool draws the prompt. */
export const PROMPT_OPTIONS: readonly TweakOption[] = ['showPath', 'showGitBranch', 'showExitStatus'];

export type SupportedShell = Shell.BASH | Shell.ZSH;

export const BLOCK_START = '# >>> codify shell-tweaks >>>';
export const BLOCK_END = '# <<< codify shell-tweaks <<<';
const TAG_PREFIX = '# codify:';
const PROMPT_SKIPPED_TAG = `${TAG_PREFIX}prompt-skipped`;

export interface ParsedBlock {
  /** Options with a tag in the block */
  options: Set<TweakOption>;
  /** The prompt options were tagged but their code was left out because another tool draws the prompt */
  promptSkipped: boolean;
}

export function isSupportedShell(shell: Shell | undefined): shell is SupportedShell {
  return shell === Shell.ZSH || shell === Shell.BASH;
}

/**
 * The block written to the shell startup file. Each enabled option gets a `# codify:<option>` tag so `refresh` can
 * read the block back. With `skipPrompt`, the prompt options keep their tags but their code is left out.
 */
export function buildBlock(shell: SupportedShell, selection: TweakSelection, skipPrompt = false): string {
  const enabled = TWEAK_OPTIONS.filter((o) => selection[o]);
  const snippets = shell === Shell.ZSH ? ZSH : BASH;

  const lines = [
    BLOCK_START,
    '# Managed by Codify (shell-tweaks). This block is rewritten on every apply: change the config instead.',
  ];

  for (const option of enabled.filter((o) => !PROMPT_OPTIONS.includes(o))) {
    lines.push(`${TAG_PREFIX}${option}`, ...snippets[option as Exclude<TweakOption, 'showExitStatus' | 'showGitBranch' | 'showPath'>]);
  }

  const promptOptions = enabled.filter((o) => PROMPT_OPTIONS.includes(o));
  if (promptOptions.length > 0) {
    lines.push(...promptOptions.map((o) => `${TAG_PREFIX}${o}`));
    if (skipPrompt) {
      lines.push(`${PROMPT_SKIPPED_TAG} (another tool draws the prompt)`);
    } else {
      const prompt = {
        showExitStatus: Boolean(selection.showExitStatus),
        showGitBranch: Boolean(selection.showGitBranch),
        showPath: Boolean(selection.showPath),
      };
      lines.push(...(shell === Shell.ZSH ? zshPrompt(prompt) : bashPrompt(prompt)));
    }
  }

  lines.push(BLOCK_END);
  return lines.join('\n');
}

/** Reads the block of a startup file. null when the file has no block. */
export function parseBlock(contents: string): ParsedBlock | null {
  const range = findBlock(contents);
  if (!range) {
    return null;
  }

  const options = new Set<TweakOption>();
  let promptSkipped = false;
  for (const line of contents.slice(range.start, range.end).split('\n')) {
    const trimmed = line.trim();
    if (trimmed.startsWith(PROMPT_SKIPPED_TAG)) {
      promptSkipped = true;
      continue;
    }

    const option = trimmed.startsWith(TAG_PREFIX) ? trimmed.slice(TAG_PREFIX.length) : undefined;
    if (option && (TWEAK_OPTIONS as readonly string[]).includes(option)) {
      options.add(option as TweakOption);
    }
  }

  return { options, promptSkipped };
}

/**
 * Puts the block in the file's contents: in place of the existing block, else at the end. A null block removes the
 * existing one along with the blank line written before it.
 */
export function replaceBlock(contents: string, block: null | string): string {
  const range = findBlock(contents);

  if (!range) {
    if (block === null) {
      return contents;
    }

    const separator = contents.length === 0 ? '' : (contents.endsWith('\n') ? '\n' : '\n\n');
    return `${contents}${separator}${block}\n`;
  }

  if (block !== null) {
    return contents.slice(0, range.start) + block + contents.slice(range.end);
  }

  // Remove the block, its line break and the blank line added before it
  let { start } = range;
  let end = range.end;
  if (contents[end] === '\n') {
    end++;
  }

  if (start >= 2 && contents.slice(start - 2, start) === '\n\n') {
    start--;
  }

  return contents.slice(0, start) + contents.slice(end);
}

/** The contents without the block, so the conflict check doesn't see Codify's own prompt */
export function withoutBlock(contents: string): string {
  return replaceBlock(contents, null);
}

const PROMPT_TOOLS: Array<{ name: string; pattern: RegExp }> = [
  { name: 'starship', pattern: /\bstarship\s+init\b/ },
  { name: 'Powerlevel10k', pattern: /powerlevel10k|\bp10k\b/ },
  { name: 'Oh My Posh', pattern: /\boh-my-posh\b/ },
  { name: 'pure', pattern: /\bprompt\s+pure\b|\bpure\.zsh\b/ },
  { name: 'Spaceship', pattern: /spaceship/ },
  { name: 'an oh-my-zsh theme', pattern: /^\s*ZSH_THEME=(?!["']{2}\s*(?:#.*)?$)["']?\S/ },
  { name: 'an Oh My Bash theme', pattern: /^\s*OSH_THEME=(?!["']{2}\s*(?:#.*)?$)["']?\S/ },
  { name: 'a Prezto theme', pattern: /zstyle\s+['"]?:prezto:module:prompt['"]?\s+theme/ },
  { name: 'Bash-it', pattern: /^\s*export\s+BASH_IT_THEME=(?!["']{2})/ },
];

/**
 * The tool that already draws the prompt in these startup file contents (starship, Powerlevel10k, an oh-my-zsh theme,
 * ...), or null. Comments are ignored.
 */
export function findPromptTool(contents: string): null | string {
  const lines = withoutBlock(contents)
    .split('\n')
    .filter((l) => !l.trim().startsWith('#'));

  for (const { name, pattern } of PROMPT_TOOLS) {
    if (lines.some((l) => pattern.test(l))) {
      return name;
    }
  }

  return null;
}

function findBlock(contents: string): { end: number; start: number; } | null {
  const start = contents.indexOf(BLOCK_START);
  if (start === -1) {
    return null;
  }

  const endMarker = contents.indexOf(BLOCK_END, start);
  if (endMarker === -1) {
    throw new Error(`Found "${BLOCK_START}" without "${BLOCK_END}" in the shell startup file. Fix or remove the block and try again.`);
  }

  return { start, end: endMarker + BLOCK_END.length };
}

// On a Mac without the Command Line Tools, /usr/bin/git is a stub that opens an install dialog. Only show the branch
// when git really works.
const GIT_CHECK = '{ [[ "$OSTYPE" != darwin* ]] || xcode-select -p >/dev/null 2>&1; } && command -v git >/dev/null 2>&1';

const ZSH = {
  betterHistory: [
    'HISTFILE="${HISTFILE:-$HOME/.zsh_history}"',
    'HISTSIZE=100000',
    'SAVEHIST=100000',
    'setopt SHARE_HISTORY HIST_IGNORE_ALL_DUPS HIST_REDUCE_BLANKS',
  ],
  historySearch: [
    'autoload -Uz up-line-or-beginning-search down-line-or-beginning-search',
    'zle -N up-line-or-beginning-search',
    'zle -N down-line-or-beginning-search',
    'bindkey \'^[[A\' up-line-or-beginning-search',
    'bindkey \'^[[B\' down-line-or-beginning-search',
    'bindkey \'^[OA\' up-line-or-beginning-search',
    'bindkey \'^[OB\' down-line-or-beginning-search',
  ],
  smartCompletion: [
    '(( $+functions[compdef] )) || { autoload -Uz compinit && compinit; }',
    'zstyle \':completion:*\' matcher-list \'m:{a-zA-Z}={A-Za-z}\'',
    'zstyle \':completion:*\' menu select',
  ],
};

const BASH = {
  betterHistory: [
    'HISTSIZE=100000',
    'HISTFILESIZE=100000',
    'HISTCONTROL=ignoreboth:erasedups',
    'shopt -s histappend',
    '[[ "$PROMPT_COMMAND" == *"history -a; history -n"* ]] || PROMPT_COMMAND="history -a; history -n${PROMPT_COMMAND:+; $PROMPT_COMMAND}"',
  ],
  historySearch: [
    'if [[ $- == *i* ]]; then',
    '  bind \'"\\e[A": history-search-backward\'',
    '  bind \'"\\e[B": history-search-forward\'',
    '  bind \'"\\eOA": history-search-backward\'',
    '  bind \'"\\eOB": history-search-forward\'',
    'fi',
  ],
  smartCompletion: [
    'if [[ $- == *i* ]]; then',
    '  bind \'set completion-ignore-case on\'',
    '  bind \'set show-all-if-ambiguous on\'',
    '  bind \'set menu-complete-display-prefix on\'',
    '  bind \'TAB: menu-complete\'',
    '  bind \'"\\e[Z": menu-complete-backward\'',
    'fi',
  ],
};

interface PromptParts {
  showExitStatus: boolean;
  showGitBranch: boolean;
  showPath: boolean;
}

// The prompt: `~/code/app (main*) ❯ `. `*` marks unstaged changes and `+` staged ones. The arrow is green, or red after
// a failed command.
function zshPrompt({ showExitStatus, showGitBranch, showPath }: PromptParts): string[] {
  const lines = ['setopt PROMPT_SUBST'];
  let prompt = '';

  if (showPath) {
    prompt += '%F{cyan}%~%f ';
  }

  if (showGitBranch) {
    lines.push(
      `if ${GIT_CHECK}; then`,
      '  autoload -Uz vcs_info add-zsh-hook',
      '  zstyle \':vcs_info:*\' enable git',
      '  zstyle \':vcs_info:git:*\' check-for-changes true',
      '  zstyle \':vcs_info:git:*\' stagedstr \'+\'',
      '  zstyle \':vcs_info:git:*\' unstagedstr \'*\'',
      '  zstyle \':vcs_info:git:*\' formats \'%F{magenta}(%b%c%u)%f \'',
      '  zstyle \':vcs_info:git:*\' actionformats \'%F{magenta}(%b|%a%c%u)%f \'',
      '  add-zsh-hook precmd vcs_info',
      'fi',
    );
    prompt += '${vcs_info_msg_0_}';
  }

  prompt += showExitStatus ? '%(?.%F{green}.%F{red})❯%f ' : '❯ ';
  lines.push(`PROMPT='${prompt}'`);
  return lines;
}

// bash builds PS1 before each prompt. The branch is referenced as a variable (never pasted into PS1) so a branch name
// like `$(cmd)` is printed, not run.
function bashPrompt({ showExitStatus, showGitBranch, showPath }: PromptParts): string[] {
  const lines: string[] = [];

  if (showGitBranch) {
    lines.push(
      `if ${GIT_CHECK}; then __codify_git=1; else __codify_git=; fi`,
      '__codify_git_branch() {',
      '  local branch marks=',
      '  branch=$(git symbolic-ref --short HEAD 2>/dev/null || git rev-parse --short HEAD 2>/dev/null) || return',
      '  git diff --cached --quiet 2>/dev/null || marks+=\'+\'',
      '  git diff --quiet 2>/dev/null || marks+=\'*\'',
      '  printf \'(%s%s) \' "$branch" "$marks"',
      '}',
    );
  }

  lines.push(
    '__codify_prompt() {',
    '  local exit_status=$?',
    '  PS1=',
  );

  if (showPath) {
    lines.push('  PS1+=\'\\[\\e[36m\\]\\w\\[\\e[0m\\] \'');
  }

  if (showGitBranch) {
    lines.push(
      '  __codify_branch=',
      '  [[ -n "$__codify_git" ]] && __codify_branch=$(__codify_git_branch)',
      '  PS1+=\'\\[\\e[35m\\]${__codify_branch}\\[\\e[0m\\]\'',
    );
  }

  if (showExitStatus) {
    lines.push(
      '  if (( exit_status == 0 )); then PS1+=\'\\[\\e[32m\\]❯\\[\\e[0m\\] \'; else PS1+=\'\\[\\e[31m\\]❯\\[\\e[0m\\] \'; fi',
    );
  } else {
    lines.push('  PS1+=\'❯ \'');
  }

  lines.push(
    '}',
    // Run first so $? is still the exit status of the user's command
    '[[ "$PROMPT_COMMAND" == *__codify_prompt* ]] || PROMPT_COMMAND="__codify_prompt${PROMPT_COMMAND:+; $PROMPT_COMMAND}"',
  );

  return lines;
}
