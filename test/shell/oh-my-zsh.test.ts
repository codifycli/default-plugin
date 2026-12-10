import { describe, expect, it } from 'vitest';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { ResourceOperation } from '@codifycli/schemas';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';

const OMZ_DIR = path.join(os.homedir(), '.oh-my-zsh');
const ZSHRC = path.join(os.homedir(), '.zshrc');

async function exists(p: string): Promise<boolean> {
  return fs.access(p).then(() => true, () => false);
}

// Runs in a new interactive zsh, so ~/.zshrc (and Oh My Zsh) is loaded. skip_global_compinit stops Debian and Ubuntu's
// /etc/zsh/zshrc from running its own compinit, which asks "Ignore insecure directories and continue [y] or abort
// compinit [n]?" on runners with group writable completion directories and waits for an answer forever. Oh My Zsh runs
// compinit itself (and skips insecure directories without asking).
async function zsh(command: string): Promise<string> {
  const { data } = await testSpawn(`skip_global_compinit=1 zsh -i -c '${command}'`);
  return data.trim();
}

describe('Oh My Zsh resource integration tests', () => {
  const pluginPath = path.resolve('./src/index.ts');

  it('Installs Oh My Zsh with a theme, plugins, custom plugins and themes', { timeout: 600_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [
      {
        type: 'oh-my-zsh',
        theme: 'agnoster',
        plugins: ['git', 'docker'],
        customPlugins: [
          { name: 'zsh-autosuggestions', url: 'https://github.com/zsh-users/zsh-autosuggestions' },
        ],
        customThemes: [
          { name: 'powerlevel10k', url: 'https://github.com/romkatv/powerlevel10k' },
        ],
        updateMode: 'disabled',
      },
    ], {
      validateApply: async () => {
        expect(await exists(path.join(OMZ_DIR, 'oh-my-zsh.sh'))).toBe(true);
        expect(await exists(path.join(OMZ_DIR, 'custom/plugins/zsh-autosuggestions/.git'))).toBe(true);
        expect(await exists(path.join(OMZ_DIR, 'custom/themes/powerlevel10k/.git'))).toBe(true);

        const zshrc = await fs.readFile(ZSHRC, 'utf8');
        expect(zshrc).toContain('plugins=(git docker zsh-autosuggestions)');
        expect(zshrc).toContain('zstyle \':omz:update\' mode disabled');

        expect(await zsh('echo $ZSH_THEME')).toContain('agnoster');
        // Defined by the git plugin
        expect(await zsh('alias gst')).toContain('git status');
      },
      testModify: {
        modifiedConfigs: [{
          type: 'oh-my-zsh',
          theme: 'powerlevel10k/powerlevel10k',
          plugins: ['git', 'z'],
          customPlugins: [
            { name: 'zsh-autosuggestions', url: 'https://github.com/zsh-users/zsh-autosuggestions' },
            { name: 'zsh-syntax-highlighting', url: 'https://github.com/zsh-users/zsh-syntax-highlighting' },
          ],
          customThemes: [
            { name: 'powerlevel10k', url: 'https://github.com/romkatv/powerlevel10k' },
          ],
          updateMode: 'reminder',
        }],
        validateModify: async () => {
          const zshrc = await fs.readFile(ZSHRC, 'utf8');
          // Built-in plugins before the custom ones, custom ones in the order they were added. docker stays: the test
          // plans without state, so a plugin left out of the config is one Codify doesn't manage (only `codify apply`
          // with state turns off a plugin removed from the config).
          expect(zshrc).toContain('plugins=(git docker z zsh-autosuggestions zsh-syntax-highlighting)');
          expect(zshrc).toContain('ZSH_THEME="powerlevel10k/powerlevel10k"');
          expect(zshrc).toContain('zstyle \':omz:update\' mode reminder');
          expect(await exists(path.join(OMZ_DIR, 'custom/plugins/zsh-syntax-highlighting/.git'))).toBe(true);
        },
      },
      validateDestroy: async () => {
        expect(await exists(OMZ_DIR)).toBe(false);

        const zshrc = await fs.readFile(ZSHRC, 'utf8').catch(() => '');
        expect(zshrc).not.toContain('oh-my-zsh.sh');
        expect(zshrc).not.toContain('ZSH_THEME');
      },
    });
  });

  it('Adopts an install made by the official installer', { timeout: 600_000 }, async () => {
    await testSpawn('git clone --depth=1 https://github.com/ohmyzsh/ohmyzsh.git ~/.oh-my-zsh');
    await testSpawn('cp ~/.oh-my-zsh/templates/zshrc.zsh-template /tmp/omz-zshrc && cat ~/.zshrc >> /tmp/omz-zshrc 2>/dev/null; mv /tmp/omz-zshrc ~/.zshrc');

    await PluginTester.fullTest(pluginPath, [
      { type: 'oh-my-zsh', theme: 'ys', plugins: ['git', 'sudo'] },
    ], {
      validatePlan: (plans) => {
        // Already installed: only the theme and a plugin change
        expect(plans[0].operation).not.toBe(ResourceOperation.CREATE);
      },
      validateApply: async () => {
        const zshrc = await fs.readFile(ZSHRC, 'utf8');
        expect(zshrc).not.toContain('managed by Codify');
        expect(zshrc).toContain('ZSH_THEME="ys"');
        expect(zshrc).toContain('plugins=(git sudo)');
        expect(zshrc.match(/source \$ZSH\/oh-my-zsh\.sh/g)).toHaveLength(1);
      },
      validateDestroy: async () => {
        expect(await exists(OMZ_DIR)).toBe(false);
        expect(await fs.readFile(ZSHRC, 'utf8')).not.toContain('oh-my-zsh.sh');
      },
    });
  });
});
