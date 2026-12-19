import { describe, expect, it } from 'vitest';

import { addPacmanRepo, hasPacmanRepo, removePacmanRepo } from './pacman-repo.js';

const CONF = `[options]
HoldPkg     = pacman glibc
Architecture = auto

[core]
Include = /etc/pacman.d/mirrorlist

[extra]
Include = /etc/pacman.d/mirrorlist
`;

describe('pacman.conf repositories', () => {
  it('adds a repository section at the end', () => {
    const updated = addPacmanRepo(CONF, 'sublime-text', 'https://download.sublimetext.com/arch/stable/x86_64');
    expect(updated).toBe(`${CONF}\n[sublime-text]\nServer = https://download.sublimetext.com/arch/stable/x86_64\n`);
    expect(hasPacmanRepo(updated, 'sublime-text')).toBe(true);
  });

  it('does not add a repository twice', () => {
    const once = addPacmanRepo(CONF, 'sublime-text', 'https://example.com');
    expect(addPacmanRepo(once, 'sublime-text', 'https://example.com')).toBe(once);
  });

  it('removes what it added', () => {
    const added = addPacmanRepo(CONF, 'sublime-text', 'https://example.com');
    expect(removePacmanRepo(added, 'sublime-text')).toBe(CONF);
  });

  it('removes a section in the middle and keeps the others', () => {
    const conf = '[core]\nInclude = a\n\n[custom]\nServer = b\n\n[extra]\nInclude = c\n';
    expect(removePacmanRepo(conf, 'custom')).toBe('[core]\nInclude = a\n\n[extra]\nInclude = c\n');
  });

  it('leaves the file alone when the section is missing', () => {
    expect(removePacmanRepo(CONF, 'nope')).toBe(CONF);
    expect(hasPacmanRepo(CONF, 'nope')).toBe(false);
  });
});
