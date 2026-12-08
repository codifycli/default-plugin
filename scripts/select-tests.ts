// Turns the `tests` input of the Test all workflows into the integration test files to run.
//
//   npx tsx scripts/select-tests.ts "nvm test/python/uv.test.ts, shell"
//
// Each item (space or comma separated) is one of:
//   - a path: a test file or a folder under test/ (`test/python/uv.test.ts`, `test/python`)
//   - a resource type: `nvm` runs test/**/nvm.test.ts and test/**/nvm-*.test.ts (not git-lfs.test.ts for `git`: that is
//     another resource's test). The resource's source file name counts too: `fnm` is fast-node-manager.ts, so
//     fast-node-manager.test.ts runs.
//   - a folder or file name under test/: `shell`, `python`, `ssh-key` (and test/homebrew/ for `homebrew`)
// When none of these match, the tests whose configs use the type (`type: 'fnm'`) run instead.
//
// Prints the files, one per line. Exits with an error when an item matches nothing, so a typo fails the run instead of
// running nothing.
import fs from 'node:fs';
import path from 'node:path';

const TEST_DIR = 'test';
const RESOURCES_DIR = 'src/resources';

function listFiles(dir: string, keep: (name: string) => boolean): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return listFiles(full, keep);
    return keep(entry.name) ? [full] : [];
  });
}

function escapeRegExp(value: string): string {
  return value.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
}

interface Resource {
  type: string;
  // The source file's name, which the tests often use (`fnm` is fast-node-manager.ts)
  fileName: string;
}

function findResources(sourceFiles: string[], readFile: (file: string) => string): Resource[] {
  return sourceFiles.flatMap((file) => {
    const id = readFile(file).match(/getSettings\(\)[\s\S]*?\bid:\s*['"]([\w-]+)['"]/)?.[1];
    return id ? [{ type: id, fileName: path.basename(file, '.ts') }] : [];
  });
}

function selectTests(
  input: string,
  allFiles: string[],
  readFile: (file: string) => string,
  sourceFiles: string[] = [],
): { files: string[]; unmatched: string[] } {
  const items = input.split(/[\s,]+/).map((item) => item.trim()).filter(Boolean);
  const resources = findResources(sourceFiles, readFile);
  const selected = new Set<string>();
  const unmatched: string[] = [];

  for (const item of items) {
    const asPath = path.normalize(item.replace(/^\.\//, '')).replace(/\/$/, '');
    let matches = allFiles.filter((file) => file === asPath || file.startsWith(asPath + path.sep));

    const resource = resources.find((r) => r.type === item);
    if (matches.length === 0 && resource) {
      // nvm.test.ts and nvm-version-aliases.test.ts, but git-lfs.test.ts belongs to git-lfs, not git
      const names = new Set([resource.type, resource.fileName]);
      const otherTests = new Set(resources.filter((r) => r !== resource)
        .flatMap((r) => [`${r.type}.test.ts`, `${r.fileName}.test.ts`]));
      matches = allFiles.filter((file) => {
        const base = path.basename(file);
        return [...names].some((name) => base === `${name}.test.ts` || (base.startsWith(`${name}-`) && !otherTests.has(base)));
      });
    }

    if (matches.length === 0) {
      // A folder or file name: shell, python, ssh, and test/homebrew/ for homebrew
      matches = allFiles.filter((file) =>
        path.basename(file) === `${item}.test.ts` || path.dirname(file).split(path.sep).includes(item));
    }

    if (matches.length === 0) {
      const usesType = new RegExp(String.raw`type:\s*['"]${escapeRegExp(item)}['"]`);
      matches = allFiles.filter((file) => usesType.test(readFile(file)));
    }

    if (matches.length === 0) unmatched.push(item);
    for (const file of matches) selected.add(file);
  }

  return { files: [...selected].sort(), unmatched };
}

const { files, unmatched } = selectTests(
  process.argv.slice(2).join(' '),
  listFiles(TEST_DIR, (name) => name.endsWith('.test.ts')),
  (file) => fs.readFileSync(file, 'utf8'),
  listFiles(RESOURCES_DIR, (name) => name.endsWith('.ts') && !name.endsWith('.test.ts')),
);

if (unmatched.length > 0) {
  console.error(`No integration tests match: ${unmatched.join(', ')}`);
  process.exit(1);
}

if (files.length === 0) {
  console.error('No tests were given.');
  process.exit(1);
}

process.stdout.write(files.join('\n') + '\n');
