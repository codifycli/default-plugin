import { describe, expect, it } from 'vitest';

import { schema, waitForUserPrompt } from './wait-for-user.js';

const strip = (text: string) => text.replaceAll(/\u001B\[\d+m/g, '');

describe('wait-for-user', () => {
  it('shows the title, message and link', () => {
    expect(strip(waitForUserPrompt({ title: 'Verify your email', message: 'Click the link.', link: 'https://example.com' })))
      .toBe('Verify your email\nClick the link.\n\nhttps://example.com\n\nPress any key once you\'re done.');
  });

  it('falls back to a default title and leaves out a missing link', () => {
    expect(strip(waitForUserPrompt({ message: 'Click the link.' })))
      .toBe('Waiting for you\nClick the link.\n\nPress any key once you\'re done.');
  });

  it('needs a message and takes no command', () => {
    expect(schema.safeParse({}).success).toBe(false);
    expect(schema.safeParse({ message: '' }).success).toBe(false);
    expect(Object.keys(schema.shape)).toEqual(['title', 'message', 'link']);
  });
});
