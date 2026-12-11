import chalk from 'chalk';

/**
 * Text of a "waiting for you" prompt (CodifyCliSender.requestPressKeyToContinuePrompt): a bold title, the message and
 * an optional link. The CLI shows it in a panel under the resource that waits, and continues on any key.
 */
export function waitPrompt({ title, message, link }: { link?: string; message: string; title?: string }): string {
  return [
    chalk.bold(title || 'Waiting for you'),
    message,
    ...(link ? ['', chalk.underline(link)] : []),
  ].join('\n');
}
