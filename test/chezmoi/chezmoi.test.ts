import { SpawnStatus } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { ResourceOperation } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import * as path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const WORK_DIR = path.join(os.homedir(), 'codify-chezmoi-test');
const FIRST_REPO = path.join(WORK_DIR, 'dotfiles');
const SECOND_REPO = path.join(WORK_DIR, 'other-dotfiles');
const FIRST_FILE = path.join(os.homedir(), '.codify-chezmoi-first');
const SECOND_FILE = path.join(os.homedir(), '.codify-chezmoi-second');
const SOURCE_DIR = path.join(os.homedir(), '.local', 'share', 'chezmoi');

/** A dotfiles repository with one file, the way chezmoi names them (dot_ for a leading dot) */
async function createRepo(dir: string, fileName: string, contents: string): Promise<void> {
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, fileName), contents);
  const git = 'git -c user.name=Codify -c user.email=codify@example.com';
  const { status, data } = await testSpawn(`cd ${dir} && git init -q -b main && git add . && ${git} commit -q -m dotfiles`);
  expect(status, data).toBe(SpawnStatus.SUCCESS);
}

describe('chezmoi resource integration tests', async () => {
  const pluginPath = path.resolve('./src/index.ts');

  beforeAll(async () => {
    await createRepo(FIRST_REPO, 'dot_codify-chezmoi-first', 'first\n');
    await createRepo(SECOND_REPO, 'dot_codify-chezmoi-second', 'second\n');
  });

  afterAll(async () => {
    await fs.rm(WORK_DIR, { recursive: true, force: true });
    await fs.rm(FIRST_FILE, { force: true });
    await fs.rm(SECOND_FILE, { force: true });
  });

  it('Installs chezmoi, applies a dotfiles repository and switches to another one', { timeout: 300000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'chezmoi',
      repository: `file://${FIRST_REPO}`,
    }], {
      validateApply: async () => {
        expect(await testSpawn('chezmoi --version')).toMatchObject({ status: SpawnStatus.SUCCESS });
        expect(await fs.readFile(FIRST_FILE, 'utf8')).toBe('first\n');

        const { data } = await testSpawn(`git -C ${SOURCE_DIR} remote get-url origin`);
        expect(data).toContain(FIRST_REPO);
      },
      testModify: {
        modifiedConfigs: [{
          type: 'chezmoi',
          repository: `file://${SECOND_REPO}/`,
        }],
        validateModify: async (plans) => {
          expect(plans[0]).toMatchObject({ operation: ResourceOperation.MODIFY });
          expect(await fs.readFile(SECOND_FILE, 'utf8')).toBe('second\n');

          const { data } = await testSpawn(`git -C ${SOURCE_DIR} remote get-url origin`);
          expect(data).toContain(SECOND_REPO);
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn('chezmoi --version')).toMatchObject({ status: SpawnStatus.ERROR });
        await expect(fs.access(SOURCE_DIR)).rejects.toThrow();

        // The dotfiles chezmoi wrote stay in the home folder
        expect(await fs.readFile(SECOND_FILE, 'utf8')).toBe('second\n');
      },
    });
  });

  it('Keeps a source folder with changes that are not pushed', { timeout: 300000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'chezmoi',
      repository: `file://${FIRST_REPO}`,
      apply: false,
    }], {
      validateApply: async () => {
        await fs.writeFile(path.join(SOURCE_DIR, 'dot_codify-chezmoi-local'), 'local\n');
      },
      validateDestroy: async () => {
        expect(await testSpawn('chezmoi --version')).toMatchObject({ status: SpawnStatus.ERROR });
        expect(await fs.readFile(path.join(SOURCE_DIR, 'dot_codify-chezmoi-local'), 'utf8')).toBe('local\n');
        await fs.rm(SOURCE_DIR, { recursive: true, force: true });
      },
    });
  });
});
