import { Ajv } from 'ajv';
import { RunningCommands, StartupOutputFilter, startupMarker, SudoError, Utils } from '@codifycli/plugin-core';
import {
  CommandRequestResponseData, CommandRequestResponseDataSchema,
  IpcMessageV2,
  MessageCmd,
} from '@codifycli/schemas';
import { nanoid } from 'nanoid';
import { SpawnOptions, spawn } from 'node:child_process';
import { constants as osConstants } from 'node:os';
import stripAnsi from 'strip-ansi';

import { shellArg } from './shell-escape.js';

const ajv = new Ajv({
  strict: true,
});
const validateSudoRequestResponse = ajv.compile(CommandRequestResponseDataSchema);

export enum SpawnStatus {
  SUCCESS = 'success',
  ERROR = 'error',
}

export interface SpawnResult {
  status: SpawnStatus,
  data: string;
}

type CodifySpawnOptions = {
  cwd?: string;
  throws?: boolean,
  requiresRoot?: boolean
  requestsTTY?: boolean,
} & Omit<SpawnOptions, 'detached' | 'shell' | 'stdio'>

/**
*
* @param cmd Command to run. Ex: `rm -rf`
* @param opts Standard options for node spawn. Additional argument:
* throws determines if a shell will throw a JS error. Defaults to true
*
* @see promiseSpawn
* @see spawn
*
* @returns SpawnResult { status: SUCCESS | ERROR; data: string }
*/
export async function codifySpawn(
  cmd: string,
  opts?: CodifySpawnOptions,
): Promise<SpawnResult> {
  const throws = opts?.throws ?? true;

  try {
    // TODO: Need to benchmark the effects of using sh vs zsh for shell.
    //  Seems like zsh shells run slower

    const result = await (opts?.requiresRoot
      ? externalSpawnWithSudo(
        cmd,
        opts,
      )
      : internalSpawn(
        cmd,
        opts ?? {},
      ));
    
    if (result.status !== SpawnStatus.SUCCESS) {
      throw new Error(result.data);
    }

    return result;
  } catch (error) {

    if (isDebug()) {
      console.error(`CodifySpawn error for command ${cmd}`, error);
    }

    // @ts-ignore
    if (error.message?.startsWith('sudo:')) {
      throw new SudoError(cmd);
    }

    if (throws) {
      throw error;
    }

    if (error instanceof Error) {
      return {
        status: SpawnStatus.ERROR,
        data: error.message,
      }
    }

    return {
      status: SpawnStatus.ERROR,
      data: String(error),
    }
  }
}

async function internalSpawn(
  cmd: string,
  opts: CodifySpawnOptions
): Promise<{ status: SpawnStatus, data: string }>  {
  return new Promise((resolve) => {
    const output: string[] = [];

    // If TERM_PROGRAM=Apple_Terminal is set then ANSI escape characters may be included
    // in the response.
    const env = { ...process.env, ...opts.env, TERM_PROGRAM: 'codify', COMMAND_MODE: 'unix2003', COLORTERM: 'truecolor' }

    // Detect shell and appropriate rc file
    const shell = process.env.SHELL || '/bin/bash';
    const shellName = shell.includes('zsh') ? 'zsh' : 'bash';
    const shellRc = Utils.getPrimaryShellRc();

    // Source start up shells to emulate a users environment vs. a non-interactive non-login shell script
    // Ignore all stdin
    // If tty is requested then we'll need to sleep 1 to avoid race conditions. This is because if the terminal updates async after the tty message is
    // displayed then it'll disappear. By adding sleep 1 it'll allow ink.js to finish all the updates before the tty message is shown
    // What the rc file prints (a greeting) comes before the marker and is dropped from the output
    const startup = startupMarker();
    const _process = spawn(`source ${shellArg(shellRc)}; ${startup.command} ${ opts.requestsTTY ? 'sleep 1;' : '' }${cmd}`, [], {
      ...opts,
      // Own process group, so stopping the command also stops what the shell started
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: shellName,
      env
    });

    // The CLI prints `Running command: ...` and can stop the command (it has no stdin, so it can't be typed into)
    let exited = false;
    const commandId = RunningCommands.started(cmd, { cwd: opts.cwd }, {
      stop() {
        stopProcessGroup(_process.pid, () => exited);
      },
    });
    
    const { stdout, stderr, stdin } = _process
    stdout.setEncoding('utf8');
    stderr.setEncoding('utf8');

    // All command output goes to stdout (stderr included): the CLI decides what to show. The plugin's stderr is for
    // messages that are always shown (Utils.log)
    const startupFilter = new StartupOutputFilter(startup.marker);
    stdout.on('data', (data) => {
      const commandOutput = startupFilter.push(data.toString());
      if (commandOutput === '') return;

      output.push(commandOutput);
      process.stdout.write(commandOutput);
    })

    // stderr is another pipe: what the rc file writes there can't be told apart by the marker, so it is kept
    stderr.on('data', (data) => {
      output.push(data.toString());
      process.stdout.write(data);
    })

    _process.on('error', (data) => {})

    _process.on('close', (code, signal) => {
      exited = true;
      // The marker never came (the rc file exited the shell): keep everything
      const heldBack = startupFilter.finish();
      if (heldBack) {
        output.push(heldBack);
        process.stdout.write(heldBack);
      }

      RunningCommands.finished(commandId, code ?? (signal ? 128 + (osConstants.signals[signal] ?? 0) : 1));
      resolve({
        status: code === 0 ? SpawnStatus.SUCCESS : SpawnStatus.ERROR,
        data: stripAnsi(output.join('\n')),
      })
    })
  })
}

async function externalSpawnWithSudo(
  cmd: string,
  opts: CodifySpawnOptions
): Promise<{ status: SpawnStatus, data: string }> {
  return new Promise((resolve) => {
    const requestId = nanoid(8);

    const listener = (data: IpcMessageV2)=> {
      if (data.requestId === requestId) {
        process.removeListener('message', listener);

        if (!validateSudoRequestResponse(data.data)) {
          throw new Error(`Invalid response for sudo request: ${JSON.stringify(validateSudoRequestResponse.errors, null, 2)}`);
        }

        resolve(data.data as unknown as CommandRequestResponseData);
      }
    }

    process.on('message', listener);

    process.send!(<IpcMessageV2>{
      cmd: MessageCmd.COMMAND_REQUEST,
      data: {
        command: cmd,
        options: opts ?? {},
      },
      requestId
    })
  });
}

export function isDebug(): boolean {
  return process.env.DEBUG != null && process.env.DEBUG.includes('codify'); // TODO: replace with debug library
}

/** Stops a command and everything its shell started: SIGTERM to the process group, then SIGKILL */
function stopProcessGroup(pid: number | undefined, hasExited: () => boolean): void {
  if (!pid) {
    return;
  }

  const kill = (signal: NodeJS.Signals) => {
    try {
      process.kill(-pid, signal);
    } catch {
      // Already exited
    }
  };

  kill('SIGTERM');
  setTimeout(() => {
    if (!hasExited()) kill('SIGKILL');
  }, 5000).unref();
}
