import { CodifyCliSender } from '@codifycli/plugin-core';

const sent = new Set<string>();

/**
 * Sends an apply note once per plugin process (one run of the CLI). For resources that write several values that each
 * need the same follow up (restart Explorer, sign out), so the summary says it once.
 */
export function sendApplyNoteOnce(message: string, resourceType: string): void {
  const key = `${resourceType}\n${message}`;
  if (sent.has(key)) {
    return;
  }

  sent.add(key);
  CodifyCliSender.sendApplyNote(message, resourceType);
}
