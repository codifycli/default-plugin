import { CodifyCliSender, SpawnStatus, Utils, getPty } from '@codifycli/plugin-core';
import chalk from 'chalk';

import { shellArg } from './shell-escape.js';

/**
 * macOS asks once per terminal app whether it may control another app with AppleScript (Privacy & Security >
 * Automation). The dialog opens outside the terminal, often behind it, and the command waits until it's answered, so
 * a run looks stuck. Resources call ensureAutomationPermission() before their first AppleScript: it sends the app a
 * harmless command, tells the user about the dialog when the answer takes a moment, and reports what they clicked.
 */

export interface AutomationTarget {
  /** Name shown to the user, ex: "UTM" */
  appName: string;
  /** Bundle identifier, ex: "com.utmapp.UTM" */
  bundleId: string;
  /** A harmless AppleScript command the app answers, sent inside `tell application id`. ex: "count virtual machines" */
  probe: string;
}

export type AutomationAnswer = 'allowed' | 'denied' | 'no-answer';

export const AUTOMATION_SETTINGS_URL = 'x-apple.systempreferences:com.apple.preference.security?Privacy_Automation';

/** How long the test command can take before Codify assumes the dialog is showing. */
const DIALOG_DELAY_MS = 1000;
/** How long the user has to answer the dialog. */
const ANSWER_TIMEOUT_SECONDS = 600;

const allowed = new Set<string>();

/**
 * Makes sure the terminal may control `target`, waiting for the user to answer the macOS dialog when it shows.
 *
 * @param onDenied what to do when the user refused (now or earlier):
 *   - "ask": open the Automation settings, wait for a key press once they turned it on, and check again (apply only).
 *   - "throw": open the Automation settings and fail with the steps (plan, where Codify can't wait for a key).
 *   - "return": return "denied" and let the resource carry on without it.
 */
export async function ensureAutomationPermission(
  target: AutomationTarget,
  { onDenied }: { onDenied: 'ask' | 'return' | 'throw' },
): Promise<AutomationAnswer> {
  if (allowed.has(target.bundleId)) {
    return 'allowed';
  }

  for (let attempt = 1; ; attempt++) {
    const answer = await askOnce(target);
    if (answer === 'allowed') {
      allowed.add(target.bundleId);
      return answer;
    }

    if (onDenied === 'return') {
      return answer;
    }

    await getPty().spawnSafe(`open ${shellArg(AUTOMATION_SETTINGS_URL)}`);
    if (onDenied === 'throw' || attempt > 3) {
      throw new Error(`${deniedMessage(target, answer)} Then run Codify again.`);
    }

    await CodifyCliSender.requestPressKeyToContinuePrompt(`${deniedMessage(target, answer)}\n\nPress any key once it's on and Codify checks again.`);
  }
}

/** Forgets that `target` was allowed, ex: after a script failed with the Automation error anyway. */
export function forgetAutomationPermission(target: AutomationTarget): void {
  allowed.delete(target.bundleId);
}

async function askOnce(target: AutomationTarget): Promise<AutomationAnswer> {
  const $ = getPty();
  // Start the app first, so a slow launch isn't mistaken for the dialog
  await $.spawnSafe(`open -g -b ${shellArg(target.bundleId)}`);
  const probe = $.spawnSafe(`osascript ${buildProbeArgs(target)}`);

  let waitingShown = false;
  const timer = new Promise<void>((resolve) => {
    setTimeout(resolve, DIALOG_DELAY_MS).unref();
  });
  const first = await Promise.race([probe.then(() => 'answered' as const), timer.then(() => 'waiting' as const)]);
  if (first === 'waiting') {
    waitingShown = true;
    Utils.log(waitingMessage(target));
  }

  const { data, status } = await probe;
  const answer = status === SpawnStatus.SUCCESS ? 'allowed' : classifyProbeError(data);
  if (waitingShown && answer === 'allowed') {
    Utils.log(chalk.green(`Thanks: ${terminalName()} can control ${target.appName} now.`));
  }

  return answer;
}

/** The osascript arguments of the test command, with a long timeout so the user has time to find the dialog. */
export function buildProbeArgs(target: AutomationTarget): string {
  return [
    `with timeout of ${ANSWER_TIMEOUT_SECONDS} seconds`,
    `tell application id "${target.bundleId}" to ${target.probe}`,
    'end timeout',
  ].map((line) => `-e ${shellArg(line)}`).join(' ');
}

/**
 * What a failed test command means. -1743: the user clicked Don't Allow (now or earlier). -1712: nobody answered in
 * time. Any other error came from the app itself, so the permission was granted.
 */
export function classifyProbeError(output: string): AutomationAnswer {
  if (isNotAuthorizedError(output)) {
    return 'denied';
  }

  if (/\(-1712\)/.test(output)) {
    return 'no-answer';
  }

  return 'allowed';
}

/** True when osascript failed because macOS didn't allow the terminal to control the app. */
export function isNotAuthorizedError(output: string): boolean {
  return /\(-1743\)|not authori[sz]ed to send apple events/i.test(output);
}

export function waitingMessage(target: AutomationTarget): string {
  return [
    chalk.yellow.bold(`⚠ Check for a macOS dialog: "${terminalName()}" wants access to control "${target.appName}".`),
    `  It opens outside the terminal, sometimes behind other windows. Click ${chalk.bold('Allow')} (or OK) so Codify can manage ${target.appName}.`,
    '  macOS only asks once. Waiting for your answer...',
  ].join('\n');
}

function deniedMessage(target: AutomationTarget, answer: AutomationAnswer): string {
  const reason = answer === 'no-answer'
    ? `macOS's dialog asking whether ${terminalName()} may control ${target.appName} wasn't answered.`
    : `macOS doesn't allow ${terminalName()} to control ${target.appName} (Don't Allow was clicked, and macOS doesn't ask again).`;
  return `${reason} Codify needs it to manage ${target.appName}. In System Settings > Privacy & Security > Automation (opened for you), find ${terminalName()} and turn on ${target.appName} under it.`;
}

const TERMINAL_NAMES: Record<string, string> = {
  'Apple_Terminal': 'Terminal',
  'iTerm.app': 'iTerm',
  'vscode': 'Visual Studio Code',
  'WarpTerminal': 'Warp',
  'ghostty': 'Ghostty',
  'WezTerm': 'WezTerm',
  'Hyper': 'Hyper',
  'tabby': 'Tabby',
};

/** Name of the app macOS asks about: the terminal Codify runs in. */
export function terminalName(termProgram = process.env.TERM_PROGRAM): string {
  return (termProgram && TERMINAL_NAMES[termProgram]) ?? 'your terminal';
}
