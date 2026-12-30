import { psQuote } from '@codifycli/plugin-core';

/**
 * Pure helpers of the windows-features resource: the PowerShell it runs and the parsing of its output. Nothing here
 * runs a process, so everything is unit tested on any OS.
 */

/** A feature name as Windows writes it: Microsoft-Windows-Subsystem-Linux, VirtualMachinePlatform, NetFx3 */
export const FEATURE_NAME_REGEX = /^[\w.-]+$/;

/** Printed when enabling or disabling a feature needs a restart to finish */
export const RESTART_MARKER = 'CODIFY_RESTART_NEEDED';

/** Optional features that developers turn on most */
export const COMMON_FEATURES = [
  'Microsoft-Windows-Subsystem-Linux',
  'VirtualMachinePlatform',
  'Microsoft-Hyper-V-All',
  'Containers',
  'Containers-DisposableClientVM',
  'HypervisorPlatform',
  'NetFx3',
  'IIS-WebServerRole',
  'TelnetClient',
  'TFTP',
  'SMB1Protocol',
  'Printing-PrintToPDFServices-Features',
  'MicrosoftWindowsPowerShellV2Root',
  'Windows-Defender-ApplicationGuard',
  'Client-ProjFS',
  'Microsoft-Hyper-V-Management-PowerShell',
  'Microsoft-Hyper-V-Tools-All',
  'DirectPlay',
  'LegacyComponents',
].filter((name, i, all) => all.indexOf(name) === i);

/** Feature names compare without case (DISM does) */
export function isSameFeature(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}

/**
 * Lists the enabled features with CIM (Win32_OptionalFeature, InstallState 1 = enabled), which a standard user can
 * read: Get-WindowsOptionalFeature needs an administrator, so a plan would ask for one.
 */
export function listEnabledFeaturesScript(): string {
  return 'Get-CimInstance -ClassName Win32_OptionalFeature -Filter \'InstallState = 1\' | ForEach-Object { $_.Name }';
}

/** The enabled features, one name per line */
export function parseFeatureList(output: string): string[] {
  const names: string[] = [];
  for (const line of output.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const name = line.trim();
    if (FEATURE_NAME_REGEX.test(name) && !names.some((existing) => isSameFeature(existing, name))) {
      names.push(name);
    }
  }

  return names;
}

/**
 * Enables a feature (with the features it depends on: -All) without restarting, and prints {@link RESTART_MARKER}
 * when Windows has to restart to finish. Runs as an administrator.
 */
export function enableFeatureScript(name: string): string {
  return [
    `$codifyResult = Enable-WindowsOptionalFeature -Online -FeatureName ${psQuote(name)} -All -NoRestart -ErrorAction Stop`,
    `if ($codifyResult.RestartNeeded) { '${RESTART_MARKER}' }`,
  ].join('\n');
}

/** Disables a feature without restarting. Prints {@link RESTART_MARKER} when a restart is needed. Runs as an administrator */
export function disableFeatureScript(name: string): string {
  return [
    `$codifyResult = Disable-WindowsOptionalFeature -Online -FeatureName ${psQuote(name)} -NoRestart -ErrorAction Stop`,
    `if ($codifyResult.RestartNeeded) { '${RESTART_MARKER}' }`,
  ].join('\n');
}

export function restartNeeded(output: string): boolean {
  return output.includes(RESTART_MARKER);
}
