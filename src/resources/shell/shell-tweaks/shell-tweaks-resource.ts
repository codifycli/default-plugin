import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  ModifyPlan,
  ParameterChange,
  Resource,
  ResourceSettings,
  Utils,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import path from 'node:path';

import { FileUtils } from '../../../utils/file-utils.js';
import {
  PROMPT_OPTIONS,
  SupportedShell,
  TWEAK_OPTIONS,
  TweakOption,
  TweakSelection,
  buildBlock,
  findPromptTool,
  isSupportedShell,
  parseBlock,
  replaceBlock,
} from './snippets.js';

export const schema = z.object({
  showPath: z.boolean().optional()
    .describe('Show the current folder in the prompt, shortened with ~ for your home folder (e.g. ~/code/app).'),
  showGitBranch: z.boolean().optional()
    .describe('Show the git branch in the prompt when you are inside a repository, with * for unstaged and + for staged changes.'),
  showExitStatus: z.boolean().optional()
    .describe('Color the prompt arrow green after a command succeeds and red after it fails.'),
  betterHistory: z.boolean().optional()
    .describe('Keep 100,000 commands of history, share it between open terminals and drop duplicates.'),
  historySearch: z.boolean().optional()
    .describe('Make the up and down arrows only go through past commands that start with what you have typed.'),
  smartCompletion: z.boolean().optional()
    .describe('Make tab completion ignore upper and lower case, and cycle through the matches (a menu you can move through with the arrows in zsh).'),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/shell/shell-tweaks/README.md' })
  .describe('Turns on popular shell tweaks (a prompt with the folder and git branch, better history, smarter completion) in your shell startup file (.zshrc, .bashrc). The prompt options are skipped when starship, Powerlevel10k or an oh-my-zsh theme already draws the prompt.');

export type ShellTweaksConfig = z.infer<typeof schema>;

const defaultConfig: Partial<ShellTweaksConfig> = {
  showPath: true,
  showGitBranch: true,
  showExitStatus: true,
  betterHistory: true,
  historySearch: true,
  smartCompletion: true,
}

const exampleGitPrompt: ExampleConfig = {
  title: 'Git-aware prompt',
  description: 'A prompt that shows the current folder and git branch, and turns red when the last command failed.',
  configs: [{
    type: 'shell-tweaks',
    showPath: true,
    showGitBranch: true,
    showExitStatus: true,
  }]
}

const exampleHistory: ExampleConfig = {
  title: 'Better history and completion',
  description: 'Keep a long history shared between terminals, search it with the arrow keys and complete names without worrying about case, while keeping your current prompt.',
  configs: [{
    type: 'shell-tweaks',
    betterHistory: true,
    historySearch: true,
    smartCompletion: true,
  }]
}

export class ShellTweaksResource extends Resource<ShellTweaksConfig> {
  getSettings(): ResourceSettings<ShellTweaksConfig> {
    return {
      id: 'shell-tweaks',
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      parameterSettings: Object.fromEntries(
        TWEAK_OPTIONS.map((option) => [option, { canModify: true, primary: true }])
      ),
      registry: {
        category: ResourceCategory.SHELL_FILES,
        keywords: ['prompt', 'ps1', 'git-branch', 'history', 'completion', 'zsh', 'bash', 'terminal', 'dotfiles'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleGitPrompt,
          example2: exampleHistory,
        },
      },
    }
  }

  override async refresh(parameters: Partial<ShellTweaksConfig>): Promise<Partial<ShellTweaksConfig> | null> {
    const shellRc = Utils.getPrimaryShellRc();
    if (!isSupportedShell(Utils.getShell())) {
      return null;
    }

    if (!(await FileUtils.fileExists(shellRc))) {
      return null;
    }

    // Warned here so it shows with the plan
    const promptTool = await this.findPromptTool();
    if (promptTool) {
      this.warnPromptSkipped(promptTool, parameters);
    }

    const block = parseBlock(await fs.readFile(shellRc, 'utf8'));
    if (!block) {
      return null;
    }

    // The prompt options were skipped while another tool drew the prompt. Once that tool is gone, report them as off
    // so the next apply writes the prompt.
    const promptMissing = block.promptSkipped && !promptTool;

    return Object.fromEntries(TWEAK_OPTIONS.map((option) => [
      option,
      block.options.has(option) && !(promptMissing && PROMPT_OPTIONS.includes(option)),
    ]));
  }

  override async create(plan: CreatePlan<ShellTweaksConfig>): Promise<void> {
    await this.writeBlock(plan.desiredConfig);
  }

  override async modify(pc: ParameterChange<ShellTweaksConfig>, plan: ModifyPlan<ShellTweaksConfig>): Promise<void> {
    // Every changed option calls modify: rebuild the whole block from the config each time (the result is the same).
    await this.writeBlock(plan.desiredConfig ?? {});
  }

  override async destroy(plan: DestroyPlan<ShellTweaksConfig>): Promise<void> {
    const shellRc = Utils.getPrimaryShellRc();
    if (!(await FileUtils.fileExists(shellRc))) {
      return;
    }

    const contents = await fs.readFile(shellRc, 'utf8');
    const updated = replaceBlock(contents, null);
    if (updated !== contents) {
      Utils.log(`Removing the shell-tweaks block from ${shellRc}`);
      await fs.writeFile(shellRc, updated, 'utf8');
    }
  }

  /**
   * Writes the block for the config. Options left out of the config keep their current state: only options set to
   * true or false change.
   */
  private async writeBlock(desired: Partial<ShellTweaksConfig>): Promise<void> {
    const shell = this.supportedShell();
    const shellRc = Utils.getPrimaryShellRc();
    const contents = (await FileUtils.fileExists(shellRc)) ? await fs.readFile(shellRc, 'utf8') : '';

    const current = parseBlock(contents);
    const selection: TweakSelection = Object.fromEntries(TWEAK_OPTIONS.map((option) => [
      option,
      desired[option] ?? current?.options.has(option) ?? false,
    ]));

    const promptTool = await this.findPromptTool();
    const updated = replaceBlock(contents, buildBlock(shell, selection, Boolean(promptTool)));
    if (updated === contents) {
      return;
    }

    const enabled = TWEAK_OPTIONS.filter((o) => selection[o]);
    Utils.log(`Updating the shell-tweaks block in ${shellRc}${enabled.length > 0 ? ` (${enabled.join(', ')})` : ''}. Open a new terminal to see the changes.`);
    await fs.writeFile(shellRc, updated, 'utf8');
  }

  private supportedShell(): SupportedShell {
    const shell = Utils.getShell();
    if (!isSupportedShell(shell)) {
      throw new Error(`shell-tweaks supports zsh and bash, but your shell is ${shell ?? 'unknown'}.`);
    }

    return shell;
  }

  /** The tool that draws the prompt in any of the startup files, or null */
  private async findPromptTool(): Promise<null | string> {
    for (const file of Utils.getShellRcFiles()) {
      if (await FileUtils.fileExists(file)) {
        const tool = findPromptTool(await fs.readFile(file, 'utf8'));
        if (tool) {
          return tool;
        }
      }
    }

    return null;
  }

  private warnPromptSkipped(promptTool: string, selection: Partial<Record<TweakOption, boolean | undefined>>): void {
    const skipped = PROMPT_OPTIONS.filter((o) => selection[o]);
    if (skipped.length > 0) {
      Utils.log(`Skipping ${skipped.join(', ')}: ${promptTool} already draws your prompt (${path.basename(Utils.getPrimaryShellRc())}).`);
    }
  }
}
