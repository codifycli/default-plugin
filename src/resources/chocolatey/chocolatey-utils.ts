import { psQuote } from '@codifycli/plugin-core';

/**
 * Pure helpers of the chocolatey resource: the PowerShell it runs and the parsing of choco's output. Nothing here runs
 * a process, so everything is unit tested on any OS.
 */

/** Chocolatey's install script, the one from https://chocolatey.org/install */
export const CHOCOLATEY_INSTALL_SCRIPT_URL = 'https://community.chocolatey.org/install.ps1';

/** A package id of the community repository: letters, digits, dots, dashes, underscores and + (notepadplusplus.install) */
export const CHOCO_PACKAGE_REGEX = /^[\w.+-]+$/;

/** Where Chocolatey lives: $env:ChocolateyInstall, else C:\ProgramData\chocolatey (the default) */
export const CHOCOLATEY_ROOT = '$(if ($env:ChocolateyInstall) { $env:ChocolateyInstall } else { Join-Path $env:ProgramData \'chocolatey\' })';

/** choco.exe by its full path, so it is found right after the install, before the Path of this process has it */
export const CHOCO_EXE = `(Join-Path ${CHOCOLATEY_ROOT} 'bin\\choco.exe')`;

/** Package ids compare without case (choco does) */
export function isSameChocoPackage(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}

/** A choco command with its arguments quoted */
export function chocoCommand(args: string[]): string {
  return `& ${CHOCO_EXE} ${args.map((arg) => (/^[\w.+-]+$/.test(arg) ? arg : psQuote(arg))).join(' ')}`;
}

export function chocoInstallCommand(id: string): string {
  return chocoCommand(['install', id, '--yes', '--no-progress', '--limit-output']);
}

export function chocoUninstallCommand(id: string): string {
  return chocoCommand(['uninstall', id, '--yes', '--no-progress', '--limit-output']);
}

/**
 * Lists the installed packages. Chocolatey 2 lists only installed packages with `choco list`; Chocolatey 1 searched the
 * online repository unless given `--local-only` (removed in 2).
 */
export function chocoListArgs(version: string): string[] {
  const major = Number.parseInt(version.trim(), 10);
  return Number.isNaN(major) || major >= 2
    ? ['list', '--limit-output']
    : ['list', '--local-only', '--limit-output'];
}

/**
 * Parses `choco list --limit-output`: one `id|version` line per package. Chocolatey itself (and its own extension
 * packages) are left out: they are the package manager, not packages to manage.
 */
export function parseChocoList(output: string): string[] {
  const ids: string[] = [];
  for (const line of output.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const match = line.trim().match(/^([\w.+-]+)\|\S+$/);
    if (!match) {
      continue;
    }

    const id = match[1];
    if (/^chocolatey(?:-core\.extension)?$/i.test(id) || ids.some((existing) => isSameChocoPackage(existing, id))) {
      continue;
    }

    ids.push(id);
  }

  return ids;
}

/** Exit codes choco returns for a success: 0, and the ones that say Windows must restart to finish (1641, 3010) */
export function chocoSucceeded(exitCode: number): boolean {
  return exitCode === 0 || needsRestart(exitCode);
}

export function needsRestart(exitCode: number): boolean {
  return exitCode === 1641 || exitCode === 3010;
}

/**
 * Removes Chocolatey the way its documentation does (https://docs.chocolatey.org/en-us/choco/uninstallation): the
 * bin folder out of the machine and user Path, the Chocolatey environment variables, then the folder itself. Runs as
 * an administrator. Path values are read without expanding `%VARIABLES%` and written back as REG_EXPAND_SZ, so the
 * other entries keep working.
 */
export function uninstallChocolateyScript(): string {
  return String.raw`
$codifyRoot = ${CHOCOLATEY_ROOT}
$codifyBin = (Join-Path $codifyRoot 'bin').TrimEnd('\')
$codifyKeys = @{
  'User' = 'HKCU:\Environment'
  'Machine' = 'HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager\Environment'
}
foreach ($codifyScope in $codifyKeys.Keys) {
  $codifyKey = Get-Item -LiteralPath $codifyKeys[$codifyScope]
  $codifyPath = $codifyKey.GetValue('Path', '', 'DoNotExpandEnvironmentNames')
  $codifyEntries = @($codifyPath -split ';' | Where-Object {
    $_ -and ($_.TrimEnd('\') -ne $codifyBin) -and ($_ -notlike '%ChocolateyInstall%*')
  })
  if ($codifyEntries.Count -ne @($codifyPath -split ';' | Where-Object { $_ }).Count) {
    New-ItemProperty -LiteralPath $codifyKeys[$codifyScope] -Name 'Path' -PropertyType ExpandString -Value ($codifyEntries -join ';') -Force | Out-Null
  }
  foreach ($codifyName in @('ChocolateyInstall', 'ChocolateyLastPathUpdate', 'ChocolateyToolsLocation')) {
    [Environment]::SetEnvironmentVariable($codifyName, $null, $codifyScope)
  }
}
if (Test-Path -LiteralPath $codifyRoot) {
  Remove-Item -LiteralPath $codifyRoot -Recurse -Force
}
`.trim();
}

function decodeXml(text: string): string {
  return text
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', '\'')
    .replaceAll('&amp;', '&');
}

/** The package ids of a page of the community repository's OData (Atom) feed, in the feed's order */
export function parseChocoFeedIds(xml: string): string[] {
  return [...xml.matchAll(/<entry>[\S\s]*?<title type="text">([^<]+)<\/title>/g)]
    .map((match) => decodeXml(match[1]).trim())
    .filter((id) => CHOCO_PACKAGE_REGEX.test(id));
}

/** The address of the feed's next page, if there is one */
export function parseChocoFeedNext(xml: string): string | undefined {
  const href = xml.match(/<link rel="next" href="([^"]+)"/)?.[1];
  return href ? decodeXml(href) : undefined;
}
