import { describe, expect, it } from 'vitest';

import {
  INIT_LINE_REGEX,
  hasInitLine,
  installCommand,
  isSupportedBash,
  isSameCandidate,
  parseCandidateList,
  sdkScript,
  sdkmanDir,
  startupLines,
  toConfigItems,
  versionFolders,
} from './sdkman-utils.js';

describe('sdkman utils', () => {
  it('finds the SDKMAN folder', () => {
    expect(sdkmanDir({}, '/home/ada')).toBe('/home/ada/.sdkman');
    expect(sdkmanDir({ SDKMAN_DIR: '/opt/sdkman' }, '/home/ada')).toBe('/opt/sdkman');
    expect(sdkmanDir({ SDKMAN_DIR: 'relative' }, '/home/ada')).toBe('/home/ada/.sdkman');
  });

  it('matches candidates by name and, when pinned, version', () => {
    expect(isSameCandidate('java', { name: 'java', version: '21.0.5-tem' })).toBe(true);
    expect(isSameCandidate({ name: 'java' }, { name: 'java', version: '21.0.5-tem' })).toBe(true);
    expect(isSameCandidate({ name: 'maven', version: '3.9.9' }, { name: 'maven', version: '3.9.9' })).toBe(true);
    expect(isSameCandidate({ name: 'maven', version: '3.9.9' }, { name: 'maven', version: '3.9.11' })).toBe(false);
    expect(isSameCandidate({ name: 'maven', version: '3.9.9' }, 'maven')).toBe(false);
    expect(isSameCandidate('gradle', 'maven')).toBe(false);
  });

  it('reads version folders without the current link', () => {
    expect(versionFolders(['current', '3.9.9', '3.9.11', '.DS_Store'])).toEqual(['3.9.11', '3.9.9']);
    expect(versionFolders(['current'])).toEqual([]);
  });

  it('reports installed candidates the way the config wrote them', () => {
    const installed = new Map([
      ['java', ['21.0.5-tem', '25.0.1-tem']],
      ['maven', ['3.9.11', '3.9.9']],
      ['scala', ['3.6.2']],
    ]);

    expect(toConfigItems(installed, ['java', { name: 'maven', version: '3.9.9' }, 'gradle'])).toEqual([
      'java',
      { name: 'maven', version: '3.9.9' },
      { name: 'maven', version: '3.9.11' },
      { name: 'scala', version: '3.6.2' },
    ]);

    expect(toConfigItems(new Map(), ['java'])).toEqual([]);
    expect(toConfigItems(new Map([['gradle', ['8.11']]]), null)).toEqual([{ name: 'gradle', version: '8.11' }]);
  });

  it('builds the commands', () => {
    expect(installCommand('java')).toBe("yes | sdk install 'java'");
    expect(installCommand({ name: 'maven', version: '3.9.9' })).toBe("yes | sdk install 'maven' '3.9.9'");

    const script = sdkScript('/home/ada/.sdkman', ['sdk install gradle']);
    expect(script).toContain("source '/home/ada/.sdkman/bin/sdkman-init.sh'");
    expect(script.endsWith('sdk install gradle')).toBe(true);
  });

  it('checks the Bash version', () => {
    expect(isSupportedBash('GNU bash, version 3.2.57(1)-release (arm64-apple-darwin24)')).toBe(false);
    expect(isSupportedBash('GNU bash, version 5.2.37(1)-release (aarch64-apple-darwin24.0.0)')).toBe(true);
    expect(isSupportedBash('')).toBe(false);
  });

  it('writes and finds the startup lines', () => {
    const lines = startupLines('/home/ada/.sdkman', '/home/ada');
    expect(lines[0]).toBe('export SDKMAN_DIR="$HOME/.sdkman"');
    expect(hasInitLine(lines.join('\n'))).toBe(true);
    expect(startupLines('/opt/sdkman', '/home/ada')[0]).toBe('export SDKMAN_DIR="/opt/sdkman"');

    // The installer's own line is found too, and comments aren't
    expect(hasInitLine('[[ -s "/Users/ada/.sdkman/bin/sdkman-init.sh" ]] && source "/Users/ada/.sdkman/bin/sdkman-init.sh"')).toBe(true);
    expect(INIT_LINE_REGEX.test('# source ~/.sdkman/bin/sdkman-init.sh')).toBe(false);
  });

  it('parses the candidate list', () => {
    expect(parseCandidateList('activemq,ant,gradle,java,\nmaven, kotlin')).toEqual(['activemq', 'ant', 'gradle', 'java', 'maven', 'kotlin']);
    expect(parseCandidateList('<html>')).toEqual([]);
  });
});
