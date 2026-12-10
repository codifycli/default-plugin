import { describe, expect, it } from 'vitest';

import { folderNameProblem, scaffoldCommand } from './web-app-utils.js';

describe('scaffoldCommand', () => {
  it('answers every create-next-app question with a flag', () => {
    const command = scaffoldCommand('next', 'my-site');
    expect(command).toMatch(/^npx --yes create-next-app@latest 'my-site' /);
    for (const flag of ['--ts', '--tailwind', '--eslint', '--app', '--no-src-dir', '--use-npm', '--skip-install', '--disable-git', '--yes']) {
      expect(command).toContain(`'${flag}'`);
    }

    expect(command).toContain(`'--import-alias' '@/*'`);
  });

  it('creates a Vite React TypeScript app without prompts or starting the dev server', () => {
    expect(scaffoldCommand('react', 'my-site'))
      .toBe(`npx --yes create-vite@latest 'my-site' --no-interactive --template react-ts --no-immediate`);
  });

  it('quotes folder names', () => {
    expect(scaffoldCommand('react', 'it\'s mine')).toContain(`'it'\\''s mine'`);
  });
});

describe('folderNameProblem', () => {
  it('accepts npm package names for Next.js', () => {
    expect(folderNameProblem('next', 'my-website')).toBeUndefined();
    expect(folderNameProblem('next', 'site_2.0')).toBeUndefined();
  });

  it('rejects names npm would refuse for Next.js', () => {
    expect(folderNameProblem('next', 'My Website')).toContain('lowercase');
    expect(folderNameProblem('next', '.hidden')).toBeDefined();
  });

  it('accepts any name for React (create-vite cleans it up)', () => {
    expect(folderNameProblem('react', 'My Website')).toBeUndefined();
  });
});
