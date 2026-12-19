import path from 'node:path';

/** The official installer's command. --exclude-skill skips installing the hf-cli skill for AI agents. */
export const HF_INSTALLER_URL = 'https://hf.co/cli/install.sh';
export const HF_INSTALLER_ARGS = ['--exclude-skill'];

/** The file the official installer puts in its virtual environment, to tell its installs apart from pip or brew ones. */
export const HF_INSTALLER_MARKER = '.hf_installer_marker';

/**
 * The virtual environment behind an `hf` command, from the command's resolved path (`readlink -f $(which hf)`):
 * the installer links ~/.local/bin/hf to <venv>/bin/hf.
 */
export function venvFromHfPath(resolvedHfPath: string): string | undefined {
  const binDir = path.dirname(resolvedHfPath);
  if (path.basename(binDir) !== 'bin') {
    return undefined;
  }

  return path.dirname(binDir);
}

/** Where the hf CLI came from, from its resolved path and whether the installer's marker file is next to it. */
export function hfInstallMethod(resolvedHfPath: string, hasInstallerMarker: boolean): 'brew' | 'installer' | 'other' {
  if (hasInstallerMarker) {
    return 'installer';
  }

  if (/\/Cellar\/hf\//.test(resolvedHfPath)) {
    return 'brew';
  }

  return 'other';
}
