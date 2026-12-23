import {
  ExampleConfig,
  Resource,
  ResourceSettings,
  SpawnStatus,
  Utils,
  getPty,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { downloadFile } from '../../utils/download.js';
import { ensureCurl } from '../../utils/ensure-curl.js';
import { shellArg } from '../../utils/shell-escape.js';
import { FileUtils } from '../../utils/file-utils.js';
import { SdkmanCandidatesParameter } from './candidates-parameter.js';
import { sdkmanBash } from './sdkman-bash.js';
import {
  CANDIDATE_NAME_REGEX,
  CANDIDATE_VERSION_REGEX,
  DIR_LINE_REGEX,
  INSTALLER_COMMENT,
  INSTALL_SCRIPT_URL,
  INIT_LINE_REGEX,
  hasInitLine,
  initScript,
  sdkmanDir,
  startupLines,
} from './sdkman-utils.js';

export const schema = z.object({
  candidates: z.array(z.union([
    z.string()
      .regex(CANDIDATE_NAME_REGEX)
      .describe('An SDK to install in the version SDKMAN recommends, e.g. "java", "gradle" or "kotlin". Any installed version counts.'),
    z.object({
      name: z.string()
        .regex(CANDIDATE_NAME_REGEX)
        .describe('The SDK (SDKMAN calls it a candidate), e.g. "java", "maven" or "springboot".'),
      version: z.string()
        .regex(CANDIDATE_VERSION_REGEX)
        .optional()
        .describe('The exact version as `sdk list <name>` prints it, e.g. "21.0.5-tem" for Temurin Java 21 or "3.9.9" for Maven. Leave it out for the recommended version.'),
    }).describe('An SDK with the version to install.'),
  ]))
    .optional()
    .describe('SDKs to install with sdk install, e.g. ["java", "gradle", { "name": "maven", "version": "3.9.9" }]. The version installed last becomes the default. SDKs you installed with sdk yourself stay.'),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/sdkman/README.md' })
  .describe('Installs SDKMAN, the version manager for Java and the JVM: it installs and switches JDKs (Temurin, Zulu, GraalVM, Corretto), Gradle, Maven, Kotlin, Scala, Spring Boot CLI and other JVM tools.');

export type SdkmanConfig = z.infer<typeof schema>;

const defaultConfig: Partial<SdkmanConfig> = {
  candidates: ['java'],
};

const exampleJavaBuild: ExampleConfig = {
  title: 'Java with Gradle and Maven',
  description: 'Install the JDK SDKMAN recommends (Eclipse Temurin) with Gradle and a pinned Maven, the usual toolkit for building Java projects.',
  configs: [{
    type: 'sdkman',
    candidates: ['java', 'gradle', { name: 'maven', version: '3.9.9' }],
  }],
};

const exampleKotlin: ExampleConfig = {
  title: 'Kotlin and Spring Boot',
  description: 'Install Java with Kotlin, Gradle and the Spring Boot CLI for starting new Spring projects, plus IntelliJ IDEA to work in.',
  configs: [
    {
      type: 'sdkman',
      candidates: ['java', 'kotlin', 'gradle', 'springboot'],
    },
    { type: 'intellij-idea' },
  ],
};

export class SdkmanResource extends Resource<SdkmanConfig> {
  getSettings(): ResourceSettings<SdkmanConfig> {
    return {
      id: 'sdkman',
      // The installer downloads with curl and unpacks with unzip. On macOS it needs Homebrew's bash (Bash 4+).
      requires: { macOS: ['homebrew'], linux: ['curl', 'unzip'] },
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      parameterSettings: {
        candidates: { stateful: new SdkmanCandidatesParameter(), order: 1, primary: true, destroyItems: true },
      },
      registry: {
        category: ResourceCategory.LANGUAGES_RUNTIMES,
        keywords: ['java', 'jdk', 'jvm', 'gradle', 'maven', 'kotlin', 'scala', 'groovy', 'springboot', 'temurin', 'graalvm', 'sdk', 'version-manager'],
        homepage: 'https://sdkman.io',
        alternatives: ['jenv'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleJavaBuild,
          example2: exampleKotlin,
        },
      },
    };
  }

  override async refresh(): Promise<Partial<SdkmanConfig> | null> {
    const exists = await fs.access(initScript(sdkmanDir())).then(() => true, () => false);
    return exists ? {} : null;
  }

  override async create(): Promise<void> {
    // SDKMAN's installer checks for zip, unzip, tar and curl before it starts (macOS has them all)
    if (Utils.isLinux()) {
      const $ = getPty();
      for (const tool of ['zip', 'tar']) {
        if ((await $.spawnSafe(`which ${tool}`)).status !== SpawnStatus.SUCCESS) {
          await Utils.installViaPkgMgr(tool);
        }
      }
    }

    const dir = sdkmanDir();
    const bash = await sdkmanBash(true);
    // The installer downloads with curl itself
    await ensureCurl();
    const temporaryDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-sdkman-'));
    try {
      const script = path.join(temporaryDir, 'install.sh');
      await downloadFile(INSTALL_SCRIPT_URL, script);
      await getPty().spawn(`${bash === 'bash' ? 'bash' : shellArg(bash)} ${shellArg(script)}`, { env: { SDKMAN_DIR: dir } });
    } finally {
      await fs.rm(temporaryDir, { recursive: true, force: true });
    }

    if (!(await this.hasInitLine())) {
      await FileUtils.addAllToStartupFile(startupLines(dir));
    }
  }

  override async destroy(): Promise<void> {
    for (const file of Utils.getShellRcFiles()) {
      if (!(await FileUtils.fileExists(file))) {
        continue;
      }

      const contents = await fs.readFile(file, 'utf8');
      if (hasInitLine(contents) || DIR_LINE_REGEX.test(contents)) {
        await FileUtils.removeLineFromFile(file, INIT_LINE_REGEX);
        await FileUtils.removeLineFromFile(file, DIR_LINE_REGEX);
        await FileUtils.removeLineFromFile(file, INSTALLER_COMMENT);
      }
    }

    const dir = sdkmanDir();
    Utils.log(`Removing ${dir}, with every JDK and tool SDKMAN installed in it.`);
    await fs.rm(dir, { recursive: true, force: true });
  }

  private async hasInitLine(): Promise<boolean> {
    for (const file of Utils.getShellRcFiles()) {
      if ((await FileUtils.fileExists(file)) && hasInitLine(await fs.readFile(file, 'utf8'))) {
        return true;
      }
    }

    return false;
  }
}
