/**
 * The oldest CLI this plugin works with. Older CLIs show all plugin stdout, see CLAUDE.md (Output). 2.2.0 is the first
 * CLI with Windows support: it reads the core `target` field (a symlink's old `target` is moved to `source`), WSL and
 * the reboot requests of wsl and windows-features. Older CLIs keep the plugin versions from before.
 */
export const MIN_SUPPORTED_CLI_VERSION: string | undefined = '2.2.0';
