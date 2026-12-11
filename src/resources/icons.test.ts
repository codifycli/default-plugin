import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { ICON_FILE, iconProblems, resourceIcons } from './icons.js';
import { RESOURCES_DIR } from './resource-declarations.js';

describe('Resource icons', () => {
  const icons = resourceIcons();
  const files = fs.readdirSync(RESOURCES_DIR, { recursive: true, encoding: 'utf8' })
    .filter((f) => path.basename(f) === ICON_FILE);

  it('finds the icons', () => {
    expect(files.length).toBeGreaterThan(30);
    expect(icons.get('homebrew')?.file).toBe(path.join('homebrew', ICON_FILE));
  });

  it('uses the closest icon in a parent folder', () => {
    expect(icons.get('github-cli-auth')?.file).toBe(path.join('github-cli', ICON_FILE));
    expect(icons.get('git-repository')?.file).toBe(path.join('git', ICON_FILE));
  });

  it('leaves resources without a logo out', () => {
    expect(icons.has('ssh-config')).toBe(false);
  });

  it.each(files)('%s is a plain, small SVG', (file) => {
    expect(iconProblems(fs.readFileSync(path.join(RESOURCES_DIR, file), 'utf8'))).toEqual([]);
  });

  it('rejects scripts and event handlers', () => {
    expect(iconProblems('<svg viewBox="0 0 24 24"><script>alert(1)</script></svg>')).not.toEqual([]);
    expect(iconProblems('<svg viewBox="0 0 24 24" onload="alert(1)"></svg>')).not.toEqual([]);
    expect(iconProblems('<svg viewBox="0 0 24 24"><path d="M0 0h24v24H0z"/></svg>')).toEqual([]);
  });
});
