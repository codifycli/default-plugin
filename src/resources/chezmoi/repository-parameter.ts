import { ParameterSetting, Plan, SpawnStatus, StatefulParameter, Utils, getPty } from '@codifycli/plugin-core';

import { FileUtils } from '../../utils/file-utils.js';
import { shellArg } from '../../utils/shell-escape.js';
import { ChezmoiConfig } from './chezmoi.js';
import { hasLocalWork, initCommand, isSameRepository } from './chezmoi-utils.js';

/**
 * The dotfiles repository chezmoi's source folder (~/.local/share/chezmoi) is a clone of. Adding it runs chezmoi
 * init (and applies it), changing it clones the new one in place of the old one, and removing it purges chezmoi's
 * source folder and config. A source folder with changes that aren't pushed is never deleted.
 */
export class ChezmoiRepositoryParameter extends StatefulParameter<ChezmoiConfig, string> {
  getSettings(): ParameterSetting {
    return {
      type: 'string',
      isEqual: (desired, current) => isSameRepository(String(desired), String(current)),
    };
  }

  override async refresh(): Promise<null | string> {
    const sourceDir = await sourcePath();
    if (!sourceDir) {
      return null;
    }

    const { status, data } = await getPty().spawnSafe(`git -C ${shellArg(sourceDir)} remote get-url origin`);
    const url = data.trim().split('\n').at(-1)?.trim();
    return status === SpawnStatus.SUCCESS && url ? url : null;
  }

  async add(valueToAdd: string, plan: Plan<ChezmoiConfig>): Promise<void> {
    // chezmoi init does nothing when the source folder is already there, so the repository would never be cloned
    const sourceDir = await sourcePath();
    if (sourceDir) {
      throw new Error(`chezmoi already has a source folder at ${sourceDir} that isn't a clone of a repository. Push it to ${valueToAdd} and run git remote add origin there, or move it away, then apply again.`);
    }

    await init(valueToAdd, plan);
  }

  async modify(newValue: string, previousValue: string, plan: Plan<ChezmoiConfig>): Promise<void> {
    const sourceDir = await sourcePath();
    if (sourceDir && await hasUnpushedWork(sourceDir)) {
      throw new Error(`chezmoi's source folder ${sourceDir} has changes that aren't pushed to ${previousValue}. Commit and push them (chezmoi cd, then git push), or move the folder away, before switching to ${newValue}.`);
    }

    await getPty().spawn('chezmoi purge --force', { interactive: true });
    await init(newValue, plan);
  }

  async remove(valueToRemove: string): Promise<void> {
    const sourceDir = await sourcePath();
    if (sourceDir && await hasUnpushedWork(sourceDir)) {
      Utils.log(`Keeping chezmoi's source folder ${sourceDir}: it has changes that aren't pushed to ${valueToRemove}.`);
      return;
    }

    // The files chezmoi wrote into your home folder stay: they are your dotfiles
    Utils.log(`Removing chezmoi's source folder and config (chezmoi purge). The dotfiles it applied to your home folder stay, and ${valueToRemove} keeps everything that was pushed.`);
    await getPty().spawn('chezmoi purge --force', { interactive: true });
  }
}

async function init(repository: string, plan: Plan<ChezmoiConfig>): Promise<void> {
  const config = plan.desiredConfig ?? {};
  // stdin: dotfiles templates often ask for an email or a machine type the first time
  await getPty().spawn(initCommand(repository, {
    apply: config.apply,
    branch: config.branch,
    ssh: config.ssh,
    promptValues: config.promptValues,
  }), { interactive: true, stdin: true });
}

/** chezmoi's source folder, when it exists */
async function sourcePath(): Promise<null | string> {
  const { status, data } = await getPty().spawnSafe('chezmoi source-path', { interactive: true });
  const dir = data.trim().split('\n').at(-1)?.trim();
  if (status !== SpawnStatus.SUCCESS || !dir || !(await FileUtils.dirExists(dir))) {
    return null;
  }

  return dir;
}

async function hasUnpushedWork(sourceDir: string): Promise<boolean> {
  const $ = getPty();
  const dir = shellArg(sourceDir);
  const status = await $.spawnSafe(`git -C ${dir} status --porcelain`, { interactive: true });
  const unpushed = await $.spawnSafe(`git -C ${dir} log --branches --not --remotes --oneline`, { interactive: true });
  if (status.status !== SpawnStatus.SUCCESS) {
    // Not a git repository: nothing chezmoi cloned, so it is the user's own
    return true;
  }

  return hasLocalWork(status.data, unpushed.status === SpawnStatus.SUCCESS ? unpushed.data : '');
}
