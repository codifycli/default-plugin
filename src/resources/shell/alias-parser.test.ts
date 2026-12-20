import { describe, expect, it } from 'vitest';

import { findAliasDeclarations, parseAliasOutput } from './alias-parser.js';
import { escapeSingleQuoted } from '../../utils/shell-escape.js';

describe('parseAliasOutput', () => {
  it('Parses zsh output', () => {
    // Printed by zsh 5.9 for the .zshrc in the next test
    const output = [
      "-='cd -'",
      '...=../..',
      "G='| grep'",
      "foo='echo '\\''hi'\\'",
      'g=git',
      "gs='git status -sb'",
      "multi=$'echo a\\necho b=c'",
      'run-help=man',
      "tab=$'echo\\ta'",
    ].join('\r\n');

    expect(parseAliasOutput(output)).toEqual([
      { alias: '-', value: 'cd -' },
      { alias: '...', value: '../..' },
      { alias: 'G', value: '| grep' },
      { alias: 'foo', value: "echo 'hi'" },
      { alias: 'g', value: 'git' },
      { alias: 'gs', value: 'git status -sb' },
      { alias: 'multi', value: 'echo a\necho b=c' },
      { alias: 'run-help', value: 'man' },
      { alias: 'tab', value: 'echo\ta' },
    ]);
  });

  it('Parses bash output, including values over several lines', () => {
    const output = [
      "alias foo='echo '\\''hi'\\'''",
      "alias ll='ls -alF'",
      "alias ls='ls --color=auto'",
      "alias multi='echo a",
      "echo b=c'",
      'alias x=\'notify-send "$([ $? = 0 ] && echo terminal)"\'',
    ].join('\n');

    expect(parseAliasOutput(output)).toEqual([
      { alias: 'foo', value: "echo 'hi'" },
      { alias: 'll', value: 'ls -alF' },
      { alias: 'ls', value: 'ls --color=auto' },
      { alias: 'multi', value: 'echo a\necho b=c' },
      { alias: 'x', value: 'notify-send "$([ $? = 0 ] && echo terminal)"' },
    ]);
  });

  it('Reads back what Codify writes', () => {
    for (const value of ["echo 'hi'", "it's", "'", "a'b'c'", 'git log --format="%h %s"', 'cd ..']) {
      const line = `alias x='${escapeSingleQuoted(value)}'`;
      expect(parseAliasOutput(line)).toEqual([{ alias: 'x', value }]);
      expect(findAliasDeclarations(line)).toMatchObject([{ alias: 'x', value }]);
    }
  });
});

describe('findAliasDeclarations', () => {
  it('Finds every kind of declaration', () => {
    const contents = [
      '# alias commented=out',
      'alias gs="git status -sb"',
      'alias g=git',
      "alias -- -='cd -'",
      "alias ...='../..'",
      "alias ..='cd ..'",
      "alias -g G='| grep'",
      "  alias indented='ls' # a comment",
      "alias multi='echo a",
      "echo b=c'",
      "alias a=1 b=2",
      "alias semi='x'; echo hi",
      'export FOO=bar',
    ].join('\n');

    expect(findAliasDeclarations(contents)).toEqual([
      { alias: 'gs', value: 'git status -sb', startLine: 1, endLine: 1, removable: true },
      { alias: 'g', value: 'git', startLine: 2, endLine: 2, removable: true },
      { alias: '-', value: 'cd -', startLine: 3, endLine: 3, removable: true },
      { alias: '...', value: '../..', startLine: 4, endLine: 4, removable: true },
      { alias: '..', value: 'cd ..', startLine: 5, endLine: 5, removable: true },
      { alias: 'G', value: '| grep', startLine: 6, endLine: 6, removable: true },
      { alias: 'indented', value: 'ls', startLine: 7, endLine: 7, removable: true },
      { alias: 'multi', value: 'echo a\necho b=c', startLine: 8, endLine: 9, removable: true },
      { alias: 'a', value: '1', startLine: 10, endLine: 10, removable: false },
      { alias: 'b', value: '2', startLine: 10, endLine: 10, removable: false },
      { alias: 'semi', value: 'x', startLine: 11, endLine: 11, removable: false },
    ]);
  });
});
