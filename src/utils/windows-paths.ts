import { Utils, psQuote } from '@codifycli/plugin-core';
import os from 'node:os';
import path from 'node:path';

import { shellArg } from './shell-escape.js';

/**
 * Helpers for the Windows code paths of resources that also run on macOS and Linux. On Windows plugin-core runs every
 * command in Windows PowerShell 5.1, so values are quoted with psQuote there and with shellArg elsewhere.
 *
 * The path builders take the environment as an argument and use path.win32, so they are unit tested on any OS.
 */

/** Quotes one argument for the shell Codify's commands run in: PowerShell on Windows, a POSIX shell elsewhere. */
export function commandArg(value: number | string, windows = Utils.isWindows()): string {
  return windows ? psQuote(String(value)) : shellArg(value);
}

/**
 * Runs a program with arguments, every one of them quoted. PowerShell only runs a quoted program name or path through
 * its call operator (`& 'C:\Program Files\...\code.cmd' --list-extensions`); without it the quoted path is a string.
 */
export function programCommand(program: string, args: Array<number | string>, windows = Utils.isWindows()): string {
  const quoted = args.map((arg) => commandArg(arg, windows));
  return windows
    ? ['&', psQuote(program), ...quoted].join(' ')
    : [shellArg(program), ...quoted].join(' ');
}

export interface WindowsFolders {
  /** %APPDATA%: settings that roam with the user (`AppData\Roaming`) */
  appData: string;
  /** %LOCALAPPDATA%: per user installs and caches (`AppData\Local`) */
  localAppData: string;
  /** %ProgramFiles%: installs for every user */
  programFiles: string;
  /** %ProgramFiles(x86)%: 32-bit installs for every user */
  programFilesX86: string;
  /** %USERPROFILE%: the home folder */
  userProfile: string;
}

/** The usual Windows folders, from the environment, with the defaults Windows uses when a variable is missing. */
export function windowsFolders(env: NodeJS.ProcessEnv = process.env, home = os.homedir()): WindowsFolders {
  const userProfile = env.USERPROFILE || home;
  return {
    appData: env.APPDATA || path.win32.join(userProfile, 'AppData', 'Roaming'),
    localAppData: env.LOCALAPPDATA || path.win32.join(userProfile, 'AppData', 'Local'),
    programFiles: env.ProgramFiles || 'C:\\Program Files',
    programFilesX86: env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)',
    userProfile,
  };
}

/** Lines of a command's output, without the carriage returns Windows programs end them with. */
export function outputLines(output: string): string[] {
  return output.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

/**
 * Quotes one argument for a Windows command line, the way programs built with the C runtime split it again
 * (CommandLineToArgvW): wrapped in double quotes when it is empty or has spaces or quotes, with the backslashes
 * before a quote doubled.
 */
export function windowsCommandLineArg(arg: string): string {
  if (arg !== '' && !/[\s"]/.test(arg)) {
    return arg;
  }

  let quoted = '"';
  let backslashes = 0;
  for (const char of arg) {
    if (char === '\\') {
      backslashes++;
      continue;
    }

    if (char === '"') {
      quoted += '\\'.repeat(backslashes * 2 + 1) + '"';
    } else {
      quoted += '\\'.repeat(backslashes) + char;
    }

    backslashes = 0;
  }

  return `${quoted}${'\\'.repeat(backslashes * 2)}"`;
}

/**
 * Runs a native program with exact arguments from PowerShell 5.1. PowerShell 5.1 drops empty arguments (`-N ''`
 * reaches ssh-keygen as nothing) and doesn't escape double quotes inside them, so the command line is built here and
 * handed to the program through ProcessStartInfo. Its output goes to the terminal like any command's, and its exit
 * code is the command's.
 */
export function nativeCommand(program: string, args: string[]): string {
  return [
    '$codifyStart = New-Object System.Diagnostics.ProcessStartInfo',
    `$codifyStart.FileName = (Get-Command ${psQuote(program)} -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source`,
    `$codifyStart.Arguments = ${psQuote(args.map((arg) => windowsCommandLineArg(arg)).join(' '))}`,
    '$codifyStart.UseShellExecute = $false',
    '$codifyProcess = [System.Diagnostics.Process]::Start($codifyStart)',
    '$codifyProcess.WaitForExit()',
    'exit $codifyProcess.ExitCode',
  ].join('\n');
}

/**
 * Moves a file to the Recycle Bin. The trash package needs an executable next to its code on Windows, which isn't
 * there once the plugin is bundled, so Windows does it through .NET.
 */
export function recycleFileCommand(file: string): string {
  return [
    'Add-Type -AssemblyName Microsoft.VisualBasic',
    `[Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile(${psQuote(file)}, 'OnlyErrorDialogs', 'SendToRecycleBin')`,
  ].join('\n');
}
