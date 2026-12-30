import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Used by the unit tests that check every resource (README, catalog). */
export const RESOURCES_DIR = path.dirname(fileURLToPath(import.meta.url));

/** Files that declare a resource (`getSettings()` returning an `id`), relative to src/resources */
export function resourceDeclarations(dir = RESOURCES_DIR): Array<{ file: string; id: string }> {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return entry.name === 'completions' ? [] : resourceDeclarations(full);
    }

    if (!entry.name.endsWith('.ts') || entry.name.endsWith('.test.ts')) {
      return [];
    }

    const source = fs.readFileSync(full, 'utf8');
    // A language installed with mise declares its id in its MiseLanguage, the base class has getSettings()
    const settingsAt = source.includes('extends MiseLanguageResource') ? 0 : source.indexOf('getSettings()');
    const id = settingsAt === -1 ? undefined : source.slice(settingsAt).match(/^\s+id: '([\w-]+)',/m)?.[1];
    return id ? [{ file: path.relative(RESOURCES_DIR, full), id }] : [];
  });
}
