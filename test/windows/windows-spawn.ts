import * as cp from 'node:child_process';

/**
 * Runs a command in Windows PowerShell 5.1 for the validation callbacks of the Windows tests. testSpawn from
 * @codifycli/plugin-test sources a Unix shell rc file, so it can't run on Windows yet. The environment is reloaded from
 * the registry first, like a new terminal (winget adds folders to the user's Path).
 */
export async function powershell(command: string): Promise<{ exitCode: number; output: string }> {
  const script = [
    '$env:Path = [Environment]::GetEnvironmentVariable(\'Path\', \'Machine\') + \';\' + [Environment]::GetEnvironmentVariable(\'Path\', \'User\')',
    '$env:WSL_UTF8 = \'1\'',
    command,
    'exit $LASTEXITCODE',
  ].join('\n');

  return new Promise((resolve) => {
    cp.execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')],
      { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, windowsHide: true },
      (error, stdout, stderr) => {
        const exitCode = error ? (typeof error.code === 'number' ? error.code : 1) : 0;
        resolve({ exitCode, output: `${stdout}${stderr}`.replaceAll('\0', '') });
      },
    );
  });
}
