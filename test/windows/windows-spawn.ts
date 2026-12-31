import * as cp from 'node:child_process';

/**
 * Runs a command in Windows PowerShell 5.1 for the validation callbacks of the Windows tests. testSpawn from
 * @codifycli/plugin-test sources a Unix shell rc file, so it can't run on Windows yet. The environment is reloaded from
 * the registry first, like a new terminal (winget adds folders to the user's Path, env-var sets variables).
 */
export async function powershell(command: string): Promise<{ exitCode: number; output: string }> {
  const script = [
    // A fresh runner prints "Preparing modules for first use" as a progress record, which a non interactive PowerShell
    // writes to stderr as CLIXML after the command's output
    '$ProgressPreference = \'SilentlyContinue\'',
    // Variables the plugin set after this process started (user variables win over machine ones, like in a new terminal)
    'foreach ($codifyScope in \'Machine\', \'User\') { $codifyVars = [Environment]::GetEnvironmentVariables($codifyScope); foreach ($codifyName in $codifyVars.Keys) { if ($codifyName -ne \'Path\') { Set-Item -LiteralPath "env:$codifyName" -Value $codifyVars[$codifyName] } } }',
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
        resolve({ exitCode, output: `${stdout}${withoutProgress(stderr)}`.replaceAll('\0', '') });
      },
    );
  });
}

/** Drops the CLIXML block PowerShell writes to stderr when it holds only progress records (errors are kept) */
function withoutProgress(stderr: string): string {
  return stderr.replaceAll(/#< CLIXML\r?\n<Objs[\s\S]*?<\/Objs>\r?\n?/g, (block) =>
    block.replaceAll(/<Obj S="progress"[\s\S]*?<\/Obj>/g, '').includes('<Obj ') ? block : '');
}
