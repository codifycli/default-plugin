import { describe, expect, it } from 'vitest';

import { diffItems, pickDeclared } from './database-items.js';
import { lastJson, lastJsonLine, parseBrewServiceInfo } from './services.js';

describe('diffItems', () => {
  const same = (a: { name: string }, b: { name: string }) => a.name === b.name;

  it('finds what to create, change and remove', () => {
    const result = diffItems(
      [{ name: 'a' }, { name: 'b', owner: 'x' }],
      [{ name: 'b', owner: 'y' }, { name: 'c' }],
      same,
    );

    expect(result).toEqual({
      create: [{ name: 'a' }],
      remove: [{ name: 'c' }],
      update: [{ current: { name: 'b', owner: 'y' }, desired: { name: 'b', owner: 'x' } }],
    });
  });

  it('ignores undefined fields', () => {
    expect(diffItems([{ name: 'a', owner: undefined }], [{ name: 'a' }], same).update).toEqual([]);
  });
});

describe('pickDeclared', () => {
  it('keeps the fields the desired item has', () => {
    expect(pickDeclared({ a: 1, b: 2, c: 3 }, { a: 0, c: 0 } as { a: number; b?: number; c: number }, ['a', 'b', 'c'])).toEqual({ a: 1, c: 3 });
  });
});

describe('service helpers', () => {
  it('reads brew services info', () => {
    expect(parseBrewServiceInfo('[{"name":"redis","running":true,"registered":false}]')).toEqual({ registered: false, running: true });
    expect(parseBrewServiceInfo('nothing')).toBeNull();
  });

  it('reads brew services info pretty printed over several lines', () => {
    // As printed by brew services info valkey --json on a GitHub macOS runner, after the shell rc's output
    const output = [
      '[oh-my-zsh] Insecure completion-dependent directories detected',
      '[',
      '  {',
      '    "name": "valkey",',
      '    "service_name": "sh.brew.valkey",',
      '    "running": true,',
      '    "loaded": true,',
      '    "pid": 76685,',
      '    "status": "started",',
      '    "file": "/Users/runner/Library/LaunchAgents/sh.brew.valkey.plist",',
      '    "registered": true,',
      '    "interval": null,',
      '    "cron": null',
      '  }',
      ']',
      '',
    ].join('\r\n');

    expect(parseBrewServiceInfo(output)).toEqual({ registered: true, running: true });
    expect(parseBrewServiceInfo(output.replace('"registered": true', '"registered": false').replace('"running": true', '"running": false')))
      .toEqual({ registered: false, running: false });
  });

  it('finds pretty printed JSON in noisy output', () => {
    expect(lastJson('Warning: x\n{\n  "a": [\n    1\n  ]\n}\ndone')).toEqual({ a: [1] });
    expect(lastJson('{"a":1}\n')).toEqual({ a: 1 });
    expect(lastJson('[\n  {"a": []},\n  {}\n]')).toEqual([{ a: [] }, {}]);
    expect(lastJson('[note] {\nnot json\n}')).toBeUndefined();
  });

  it('finds the JSON line in noisy output', () => {
    expect(lastJsonLine('Warning: something\n{"a":1}\n')).toEqual({ a: 1 });
    expect(lastJsonLine('[1,2]\r\n')).toEqual([1, 2]);
    expect(lastJsonLine('no json')).toBeUndefined();
  });
});
