import { ApplyNotes, CodifyCliSender, base64Output, decodeBase64Lines, psQuote, runPowerShell } from '@codifycli/plugin-core';

/**
 * The user's environment variables on Windows: values of `HKCU\Environment`, which every new process gets (Explorer
 * reads them at sign in and when it is told they changed). Used by env-var and env-vars instead of a shell startup
 * file. `Path` is left to the path resource.
 */

const ENVIRONMENT_KEY = 'HKCU:\\Environment';

/**
 * A config value as Windows stores it. Configs use shell references (`$HOME/.bun`, `${PNPM_HOME}`); Windows uses
 * `%NAME%` in values of type REG_EXPAND_SZ. `$HOME` becomes `%USERPROFILE%`, since Windows has no HOME.
 */
export function toWindowsEnvValue(value: string): { value: string; expand: boolean } {
  const converted = value.replaceAll(/\$\{([A-Z_a-z]\w*)\}|\$([A-Z_a-z]\w*)/g, (_, braced?: string, bare?: string) => {
    const name = braced ?? bare!;
    return `%${name === 'HOME' ? 'USERPROFILE' : name}%`;
  });

  return { value: converted, expand: /%[^%]+%/.test(converted) };
}

/** The stored value, written the way the config does when it is the same value (so the plan sees no change) */
export function fromWindowsEnvValue(stored: string, desired?: string): string {
  return desired !== undefined && toWindowsEnvValue(desired).value === stored ? desired : stored;
}

export function isPathVariable(name: string): boolean {
  return name.toLowerCase() === 'path';
}

/** Values Windows can't store as one variable */
export function isValidWindowsEnvValue(value: string): boolean {
  return !/[\0\n\r]/.test(value);
}

/** Tells running programs (Explorer, so new terminals) that the user's environment changed. See plugin-core's writeUserPath */
const BROADCAST = String.raw`[Environment]::SetEnvironmentVariable('CODIFY_ENVIRONMENT_CHANGED', $null, 'User')`;

/** Prints every user variable as base64 of a JSON object (name → value as stored, `%NAME%` not expanded) */
export const READ_USER_VARIABLES_SCRIPT = [
  `$codifyKey = Get-Item -LiteralPath ${psQuote(ENVIRONMENT_KEY)}`,
  '$codifyVars = @{}',
  'foreach ($codifyName in $codifyKey.GetValueNames()) { $codifyVars[$codifyName] = [string]$codifyKey.GetValue($codifyName, \'\', \'DoNotExpandEnvironmentNames\') }',
  base64Output('($codifyVars | ConvertTo-Json -Compress)'),
].join('\n');

export function setUserVariableScript(name: string, value: string): string {
  const stored = toWindowsEnvValue(value);
  return [
    `New-ItemProperty -LiteralPath ${psQuote(ENVIRONMENT_KEY)} -Name ${psQuote(name)} -PropertyType ${stored.expand ? 'ExpandString' : 'String'} -Value ${psQuote(stored.value)} -Force | Out-Null`,
    BROADCAST,
  ].join('\n');
}

export function removeUserVariableScript(name: string): string {
  return [
    `Remove-ItemProperty -LiteralPath ${psQuote(ENVIRONMENT_KEY)} -Name ${psQuote(name)} -ErrorAction SilentlyContinue`,
    BROADCAST,
  ].join('\n');
}

/** Every user variable except Path, as stored */
export async function readUserVariables(): Promise<Map<string, string>> {
  const { exitCode, stderr, stdout } = await runPowerShell(READ_USER_VARIABLES_SCRIPT);
  if (exitCode !== 0) {
    throw new Error(`Unable to read the user's environment variables: ${stderr}`);
  }

  const json = decodeBase64Lines(stdout)[0];
  const parsed = json ? JSON.parse(json) as Record<string, string> : {};
  return new Map(Object.entries(parsed).filter(([name]) => !isPathVariable(name)));
}

/** The variable's stored value; names are compared without case, like Windows does */
export function findVariable(variables: Map<string, string>, name: string): string | undefined {
  for (const [existing, value] of variables) {
    if (existing.toLowerCase() === name.toLowerCase()) {
      return value;
    }
  }

  return undefined;
}

export async function setUserVariable(name: string, value: string): Promise<void> {
  if (isPathVariable(name)) {
    throw new Error('Path is a list of folders: use the path resource to add to it.');
  }

  const { exitCode, stderr } = await runPowerShell(setUserVariableScript(name, value));
  if (exitCode !== 0) {
    throw new Error(`Unable to set the environment variable ${name}: ${stderr}`);
  }

  CodifyCliSender.sendApplyNote(ApplyNotes.NEW_SHELL_REQUIRED);
}

export async function removeUserVariable(name: string): Promise<void> {
  const { exitCode, stderr } = await runPowerShell(removeUserVariableScript(name));
  if (exitCode !== 0) {
    throw new Error(`Unable to remove the environment variable ${name}: ${stderr}`);
  }

  CodifyCliSender.sendApplyNote(ApplyNotes.NEW_SHELL_REQUIRED);
}
