import { Shell } from '@codifycli/plugin-core';

/**
 * A tool written the way `mise use` takes it: `<tool>@<version>`. The tool can be a registry name (node), a backend
 * identifier (npm:prettier, ubi:BurntSushi/ripgrep) or a scoped npm package (npm:@antfu/ni), so the version starts
 * after the last @ that isn't the first character.
 */
export const TOOL_SPEC_REGEX = /^[\w.:/+-]+[\w.:/@+-]*@[\w.:/+-]+$/;

export interface ToolSpec {
  tool: string;
  version: string;
}

export function parseToolSpec(spec: string): null | ToolSpec {
  const at = spec.lastIndexOf('@');
  if (at <= 0 || at === spec.length - 1) {
    return null;
  }

  return { tool: spec.slice(0, at), version: spec.slice(at + 1) };
}

/** Every version listed for a tool, in the order they appear, so `mise use` keeps all of them. */
export function versionsOfTool(specs: string[], tool: string): string[] {
  return specs.filter((spec) => parseToolSpec(spec)?.tool === tool);
}

interface MiseLsEntry {
  installed?: boolean;
  requested_version?: string;
}

/**
 * Turns `mise ls --global --json` into the tool@version list written in the global config. The version is the one
 * requested in the config (lts, 22, latest), not the one it resolved to, so it compares equal to what the user wrote.
 * Requests that aren't installed are left out so the plan installs them.
 */
export function parseGlobalTools(json: string): string[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return [];
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return [];
  }

  const result: string[] = [];
  for (const [tool, entries] of Object.entries(parsed as Record<string, unknown>)) {
    if (!Array.isArray(entries)) {
      continue;
    }

    for (const entry of entries as MiseLsEntry[]) {
      if (entry?.installed && entry.requested_version) {
        const spec = `${tool}@${entry.requested_version}`;
        if (!result.includes(spec)) {
          result.push(spec);
        }
      }
    }
  }

  return result;
}

/** mise can activate itself in bash, zsh and fish. Codify writes to bash or zsh startup files. */
export function activationShell(shell: Shell | undefined, isMacOS: boolean): 'bash' | 'zsh' {
  if (shell === Shell.BASH) {
    return 'bash';
  }

  if (shell === Shell.ZSH) {
    return 'zsh';
  }

  return isMacOS ? 'zsh' : 'bash';
}

export function activationLine(shell: 'bash' | 'zsh'): string {
  return `eval "$(mise activate ${shell})"`;
}

/** Any line that already activates mise, including ones with a full path (eval "$(~/.local/bin/mise activate zsh)"). */
export function hasActivation(rcContents: string): boolean {
  return rcContents
    .split('\n')
    .some((line) => !line.trim().startsWith('#') && /\bmise["']?\s+activate\b/.test(line));
}
