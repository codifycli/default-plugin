import { describe, expect, it } from 'vitest';

import { commandsForMajorVersion, parseGoenvMajorVersion } from './goenv-cli.js';

describe('goenv cli', () => {
  it('parses the major version', () => {
    expect(parseGoenvMajorVersion('goenv 3.2.3\n')).toBe(3);
    expect(parseGoenvMajorVersion('goenv 2.2.50')).toBe(2);
    expect(parseGoenvMajorVersion('zsh: command not found: goenv')).toBeNull();
  });

  it('uses the non-deprecated, non-interactive commands of goenv 3', () => {
    const v3 = commandsForMajorVersion(3);
    expect(v3.install('1.23.4')).toBe("goenv install --skip-existing --quiet --yes '1.23.4'");
    expect(v3.setGlobal('1.23.4')).toBe("goenv use '1.23.4' --global --yes --quiet");
    expect(v3.listInstalled).toBe('goenv list --bare');
    expect(v3.readGlobal).toContain('2>/dev/null');
  });

  it('falls back to the goenv 2 commands', () => {
    expect(commandsForMajorVersion(null).setGlobal('1.23.4')).toBe("goenv global '1.23.4'");
    expect(commandsForMajorVersion(2).uninstall('1.23.4')).toBe("goenv uninstall --force '1.23.4'");
  });
});
