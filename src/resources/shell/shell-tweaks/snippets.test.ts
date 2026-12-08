import { Shell } from '@codifycli/plugin-core';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  BLOCK_END,
  BLOCK_START,
  buildBlock,
  findPromptTool,
  parseBlock,
  replaceBlock,
  TWEAK_OPTIONS,
} from './snippets.js';

const ALL_ON = Object.fromEntries(TWEAK_OPTIONS.map((o) => [o, true]));

describe('shell-tweaks block', () => {
  it.each([Shell.ZSH, Shell.BASH] as const)('reads back the options it wrote (%s)', (shell) => {
    const block = buildBlock(shell, { showGitBranch: true, betterHistory: true, smartCompletion: false });
    expect(parseBlock(block)).toEqual({
      options: new Set(['betterHistory', 'showGitBranch']),
      promptSkipped: false,
    });
  });

  it('writes no prompt when no prompt option is on', () => {
    const block = buildBlock(Shell.ZSH, { betterHistory: true });
    expect(block).not.toContain('PROMPT=');
    expect(buildBlock(Shell.BASH, { betterHistory: true })).not.toContain('__codify_prompt');
  });

  it('keeps the tags but leaves out the prompt when another tool draws it', () => {
    const block = buildBlock(Shell.ZSH, { showPath: true, betterHistory: true }, true);
    expect(block).not.toContain('PROMPT=');
    expect(block).toContain('SAVEHIST');
    expect(parseBlock(block)).toEqual({
      options: new Set(['betterHistory', 'showPath']),
      promptSkipped: true,
    });
  });

  it('appends the block, replaces it in place and removes it', () => {
    const original = 'export FOO=1\nalias ll="ls -l"\n';

    const added = replaceBlock(original, buildBlock(Shell.ZSH, { betterHistory: true }));
    expect(added.startsWith(`${original}\n${BLOCK_START}`)).toBe(true);
    expect(added.endsWith(`${BLOCK_END}\n`)).toBe(true);

    const withMore = `${added}export BAR=2\n`;
    const replaced = replaceBlock(withMore, buildBlock(Shell.ZSH, { historySearch: true }));
    expect(replaced.startsWith(original)).toBe(true);
    expect(replaced.endsWith(`${BLOCK_END}\nexport BAR=2\n`)).toBe(true);
    expect(parseBlock(replaced)?.options).toEqual(new Set(['historySearch']));

    expect(replaceBlock(added, null)).toBe(original);
    expect(replaceBlock(withMore, null)).toBe(`${original}export BAR=2\n`);
    expect(replaceBlock(original, null)).toBe(original);
  });

  it('adds a block to an empty file and a file without a trailing line break', () => {
    const block = buildBlock(Shell.BASH, {});
    expect(replaceBlock('', block)).toBe(`${block}\n`);
    expect(replaceBlock('export FOO=1', block)).toBe(`export FOO=1\n\n${block}\n`);
  });

  it('refuses a block without its end marker', () => {
    expect(() => parseBlock(`${BLOCK_START}\n# codify:showPath\n`)).toThrow(/without/);
  });
});

describe('findPromptTool', () => {
  it.each([
    ['eval "$(starship init zsh)"', 'starship'],
    ['source ~/powerlevel10k/powerlevel10k.zsh-theme', 'Powerlevel10k'],
    ['[[ ! -f ~/.p10k.zsh ]] || source ~/.p10k.zsh', 'Powerlevel10k'],
    ['eval "$(oh-my-posh init zsh)"', 'Oh My Posh'],
    ['ZSH_THEME="robbyrussell"', 'an oh-my-zsh theme'],
    ['OSH_THEME="font"', 'an Oh My Bash theme'],
  ])('finds %s', (line, tool) => {
    expect(findPromptTool(`export FOO=1\n${line}\n`)).toBe(tool);
  });

  it.each([
    'ZSH_THEME=""',
    '# eval "$(starship init zsh)"',
    'export PATH="$HOME/bin:$PATH"',
  ])('ignores %s', (line) => {
    expect(findPromptTool(`${line}\n`)).toBeNull();
  });

  it('ignores its own block', () => {
    expect(findPromptTool(buildBlock(Shell.ZSH, ALL_ON))).toBeNull();
  });
});

function hasShell(shell: string): boolean {
  return spawnSync('which', [shell]).status === 0;
}

// Runs the generated code in a real shell with a throw-away HOME. Nothing is installed or changed outside of it.
describe('generated code runs', () => {
  let home: string;
  let repo: string;

  beforeAll(() => {
    // The real path: on macOS the temp folder is behind a symlink (/var -> /private/var) and the shells start in the
    // resolved folder, so a HOME through the symlink would never be shortened to ~
    home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'shell-tweaks-')));
    repo = path.join(home, 'repo');
    fs.mkdirSync(repo);
    const git = (...args: string[]) => execFileSync('git', args, { cwd: repo, env: { ...process.env, HOME: home } });
    git('init', '-q', '-b', 'feature-x');
    fs.writeFileSync(path.join(repo, 'a.txt'), 'a');
    git('add', 'a.txt');
    git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'init');
    fs.writeFileSync(path.join(repo, 'a.txt'), 'changed');
  });

  afterAll(() => {
    fs.rmSync(home, { recursive: true, force: true });
  });

  const env = () => ({ COLUMNS: '1000', HOME: home, PATH: process.env.PATH, TERM: 'xterm-256color', ZDOTDIR: home });
  const isIgnoredWarning = (line: string) => /cannot set terminal process group|no job control|bind: warning/.test(line);

  function run(shell: 'bash' | 'zsh', block: string, script: string): string {
    const rc = path.join(home, shell === 'zsh' ? '.zshrc' : '.bashrc');
    fs.writeFileSync(rc, `${block}\n`);
    const result = spawnSync(shell, ['-i', '-c', script], { cwd: repo, encoding: 'utf8', env: env() });
    expect(result.stderr.split('\n').filter((l) => l && !isIgnoredWarning(l))).toEqual([]);
    return result.stdout;
  }

  // Types the commands into an interactive bash, so bash itself draws the prompt before each one. `${PS1@P}` would be
  // simpler but needs bash 4.4, and macOS still ships bash 3.2. Returns the prompts (bash draws them on stderr) and
  // the output of the commands.
  function typeIntoBash(block: string, commands: string[]): { output: string; prompts: string } {
    fs.writeFileSync(path.join(home, '.bashrc'), `${block}\n`);
    const result = spawnSync('bash', ['-i'], { cwd: repo, encoding: 'utf8', env: env(), input: `${commands.join('\n')}\nexit\n` });
    const errors = result.stderr.split(/[\n\r]/).filter((l) => /bash: |command not found/.test(l) && !isIgnoredWarning(l));
    expect(errors).toEqual([]);
    // Without readline's \x01 \x02 markers around the escape codes
    return { output: result.stdout, prompts: result.stderr.replaceAll(/[\u0001\u0002]/g, '') };
  }

  it.skipIf(!hasShell('zsh'))('zsh: shows the folder, the branch and the exit status', () => {
    const block = buildBlock(Shell.ZSH, ALL_ON);
    const output = run('zsh', block, [
      'false',
      'vcs_info',
      'print -rP -- "$PROMPT"',
      'echo "HISTSIZE=$HISTSIZE"',
      'bindkey "^[[A"',
    ].join('; '));

    expect(output).toContain('~/repo');
    expect(output).toContain('(feature-x*)');
    expect(output).toContain('HISTSIZE=100000');
    expect(output).toContain('up-line-or-beginning-search');
  });

  it.skipIf(!hasShell('bash'))('bash: shows the folder, the branch and the exit status', () => {
    const block = buildBlock(Shell.BASH, ALL_ON);
    const { output, prompts } = typeIntoBash(block, [
      'false',
      'echo "HISTSIZE=$HISTSIZE"',
      'echo "PC=$PROMPT_COMMAND"',
    ]);

    expect(prompts).toContain('~/repo');
    expect(prompts).toContain('(feature-x*)');
    // green at first, red after `false`
    expect(prompts).toContain('\u001B[32m❯');
    expect(prompts).toContain('\u001B[31m❯');
    expect(output).toContain('HISTSIZE=100000');
    expect(output).toContain('PC=__codify_prompt; history -a; history -n');
  });

  it.skipIf(!hasShell('bash'))('bash: prints a branch name instead of running it', () => {
    const evil = path.join(home, 'evil');
    execFileSync('git', ['checkout', '-qb', '$(touch${IFS}evil)'], { cwd: repo, env: { ...process.env, HOME: home } });
    try {
      const { prompts } = typeIntoBash(buildBlock(Shell.BASH, { showGitBranch: true }), ['true']);
      expect(prompts).toContain('($(touch${IFS}evil)*)');
      expect(fs.existsSync(evil) || fs.existsSync(path.join(repo, 'evil'))).toBe(false);
    } finally {
      execFileSync('git', ['checkout', '-q', 'feature-x'], { cwd: repo, env: { ...process.env, HOME: home } });
    }
  });
});
