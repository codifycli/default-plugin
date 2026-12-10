import { shellArg, shellArgs } from '../../utils/shell-escape.js';

export const FRAMEWORKS = ['next', 'react'] as const;
export type WebAppFramework = typeof FRAMEWORKS[number];

// npm package names: create-next-app names the app after its folder and refuses anything npm wouldn't publish.
const PACKAGE_NAME_REGEX = /^[\da-z~-][\d._a-z~-]*$/;

/**
 * The command that scaffolds the app into `name`, run in the parent folder. Every question the generators ask is
 * answered with a flag, and dependencies are left to project-install, so the command never waits for input.
 */
export function scaffoldCommand(framework: WebAppFramework, name: string): string {
  switch (framework) {
    case 'next': {
      return `npx --yes create-next-app@latest ${shellArgs([
        name,
        '--ts',
        '--tailwind',
        '--eslint',
        '--app',
        '--no-src-dir',
        '--import-alias',
        '@/*',
        '--use-npm',
        '--skip-install',
        '--disable-git',
        '--yes',
      ])}`;
    }

    case 'react': {
      return `npx --yes create-vite@latest ${shellArg(name)} --no-interactive --template react-ts --no-immediate`;
    }
  }
}

/** create-next-app names the app after its folder, so the folder name has to be a valid npm package name. */
export function folderNameProblem(framework: WebAppFramework, name: string): string | undefined {
  if (framework === 'next' && (name.length > 214 || !PACKAGE_NAME_REGEX.test(name))) {
    return `the folder name "${name}" is used as the app's package name, so it has to be lowercase letters, numbers, dashes, dots or underscores (e.g. my-website)`;
  }

  return undefined;
}
