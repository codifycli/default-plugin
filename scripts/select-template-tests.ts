/**
 * Prints the jobs of the Test templates workflow as a JSON list ({ template, os, runner, timeout }).
 *
 *   npx tsx scripts/select-template-tests.ts                              every template with a test.json
 *   npx tsx scripts/select-template-tests.ts "github-projects/langfuse"   only these (space or comma separated)
 *   npx tsx scripts/select-template-tests.ts --changed <base-ref>         templates with a file changed since <base-ref>
 *   ... --os linux                                                        only one OS
 */
import { execFileSync } from 'node:child_process';

import { type TestOs, testMatrix } from './template-tests.js';

const args = process.argv.slice(2);
const option = (flag: string) => {
  const index = args.indexOf(flag);
  if (index === -1) return undefined;
  const [value] = args.splice(index, 2).slice(1);
  return value;
};

const base = option('--changed');
const os = option('--os');
const names = args.join(' ').split(/[\s,]+/).filter(Boolean);
const changed = base
  ? execFileSync('git', ['diff', '--name-only', `${base}...HEAD`], { encoding: 'utf8' }).split('\n').filter(Boolean)
  : undefined;

console.log(JSON.stringify(testMatrix(names, changed, os ? [os as TestOs] : undefined)));
