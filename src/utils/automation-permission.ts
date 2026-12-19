import { CodifyCliSender, SpawnStatus, getPty } from '@codifycli/plugin-core';
import chalk from 'chalk';

import { shellArg } from './shell-escape.js';
import { waitPrompt } from './wait-prompt.js';

/**
 * macOS asks once per terminal app whether it may control another app with AppleScript (Privacy & Security >
 * Automation). The dialog opens outside the terminal, often behind it, and the command waits until it's answered, so
 * a run looks stuck. Resources call ensureAutomationPermission() before their first AppleScript: it sends the app a
 * harmless command, and when the answer takes a moment it shows the CLI's "waiting for you" panel pointing at the
 * dialog. The result of the command says what they clicked.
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

/** How long to wait for the answer after a key press before asking again (the dialog may still be open). */
const AFTER_KEY_MS = 2000;

const allowed = new Set<string>();
/** Checks in progress, so resources refreshed in parallel share one dialog and one prompt. */
const inFlight = new Map<string, Promise<AutomationAnswer>>();

/**
 * Makes sure the terminal may control `target`, waiting for the user to answer the macOS dialog when it shows.
 *
 * @param onDenied what to do when the user refused (now or earlier):
 *   - "ask": open the Automation settings, wait for a key press once they turned it on, and check again.
 *   - "throw": open the Automation settings and fail with the steps.
 *   - "return": return "denied" and let the resource carry on without it.
 */
export async function ensureAutomationPermission(
  target: AutomationTarget,
  { onDenied }: { onDenied: 'ask' | 'return' | 'throw' },
): Promise<AutomationAnswer> {
  if (allowed.has(target.bundleId)) {
    return 'allowed';
  }

  let check = inFlight.get(target.bundleId);
  if (!check) {
    check = checkPermission(target, onDenied).finally(() => inFlight.delete(target.bundleId));
    inFlight.set(target.bundleId, check);
  }

  return check;
}

async function checkPermission(target: AutomationTarget, onDenied: 'ask' | 'return' | 'throw'): Promise<AutomationAnswer> {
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

    await CodifyCliSender.requestPressKeyToContinuePrompt(deniedPrompt(target, answer));
  }
}

/** Forgets that `target` was allowed, ex: after a script failed with the Automation error anyway. */
export function forgetAutomationPermission(target: AutomationTarget): void {
  allowed.delete(target.bundleId);
}

/**
 * Sends the test command. When it doesn't answer within a second, macOS shows its dialog: the "waiting for you"
 * panel points the user at it until it's answered. The answer of the dialog is the result of the test command.
 */
async function askOnce(target: AutomationTarget): Promise<AutomationAnswer> {
  const $ = getPty();
  // Start the app first, so a slow launch isn't mistaken for the dialog
  await $.spawnSafe(`open -g -b ${shellArg(target.bundleId)}`);
  const probe = $.spawnSafe(`osascript ${buildProbeArgs(target)}`);
  let answered = false;
  void probe.then(() => { answered = true; });

  await within(probe, DIALOG_DELAY_MS);
  for (let shown = 0; !answered; shown++) {
    await CodifyCliSender.requestPressKeyToContinuePrompt(dialogPrompt(target, shown > 0));
    await within(probe, AFTER_KEY_MS);
  }

  const { data, status } = await probe;
  return status === SpawnStatus.SUCCESS ? 'allowed' : classifyProbeError(data);
}

/** Waits for `promise`, at most `ms`. */
async function within(promise: Promise<unknown>, ms: number): Promise<void> {
  let timer: NodeJS.Timeout | undefined;
  await Promise.race([
    promise,
    new Promise<void>((resolve) => { timer = setTimeout(resolve, ms); }),
  ]);
  clearTimeout(timer);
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

/** The panel shown while macOS's dialog is open. `again`: a key was pressed but the dialog isn't answered yet. */
export function dialogPrompt(target: AutomationTarget, again = false): string {
  const terminal = terminalName();
  return waitPrompt({
    title: again ? 'macOS is still waiting for your answer' : `Allow ${terminal} to control ${target.appName}`,
    message: [
      'macOS is asking in a dialog outside this terminal. It can be hidden behind other windows:',
      '',
      `  ${chalk.cyan(`"${terminal}" wants access to control "${target.appName}".`)}`,
      '',
      `Click ${chalk.bold('Allow')} in that dialog, then press any key here. Codify needs it to manage ${target.appName}, and macOS only asks once.`,
    ].join('\n'),
  });
}

/** The panel shown after the user refused, while they turn it on in System Settings. */
export function deniedPrompt(target: AutomationTarget, answer: AutomationAnswer): string {
  const terminal = terminalName();
  return waitPrompt({
    title: `Turn on ${target.appName} for ${terminal} in System Settings`,
    message: [
      answer === 'no-answer'
        ? `macOS's dialog wasn't answered, so ${terminal} can't control ${target.appName} yet.`
        : `${terminal} isn't allowed to control ${target.appName}, and macOS won't ask again.`,
      '',
      `1. In ${chalk.bold('Privacy & Security > Automation')} (System Settings just opened it), find ${chalk.bold(terminal)}`,
      `2. Turn on ${chalk.bold(target.appName)} under it`,
      '3. Press any key here, and Codify checks again',
    ].join('\n'),
  });
}

function deniedMessage(target: AutomationTarget, answer: AutomationAnswer): string {
  const reason = answer === 'no-answer'
    ? `macOS's dialog asking whether ${terminalName()} may control ${target.appName} wasn't answered.`
    : `macOS doesn't allow ${terminalName()} to control ${target.appName} (Don't Allow was clicked, and macOS doesn't ask again).`;
  return `${reason} Codify needs it to manage ${target.appName}. In System Settings > Privacy & Security > Automation, find ${terminalName()} and turn on ${target.appName} under it.`;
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
