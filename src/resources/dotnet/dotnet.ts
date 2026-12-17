import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  ModifyPlan,
  PackageManager,
  ParameterChange,
  Resource,
  ResourceSettings,
  SpawnStatus,
  Utils,
  getPty,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs/promises';

import { runInstallScript } from '../../utils/download.js';
import { FileUtils } from '../../utils/file-utils.js';
import { versionsArraySchema } from '../../utils/version-aliases.js';
import {
  DOTNET_BIN,
  DOTNET_ENV,
  DOTNET_PATH_LINE,
  DOTNET_PATH_REGEX,
  DOTNET_ROOT,
  DOTNET_ROOT_LINE,
  DOTNET_ROOT_REGEX,
  INSTALL_SCRIPT_URL,
  TELEMETRY_LINE,
  TELEMETRY_REGEX,
  TOOL_ID_REGEX,
} from './dotnet-utils.js';
import { DotnetGlobalToolsParameter } from './global-tools-parameter.js';
import { DotnetSdkVersionsParameter } from './sdk-versions-parameter.js';

export const schema = z.object({
  sdkVersions: versionsArraySchema(
    ['latest', 'lts'],
    '.NET SDK versions to install, e.g. ["lts"], ["10.0", "8.0"] or ["9.0.308"]. A channel like "8.0" installs its newest SDK.',
  ).optional(),
  globalTools: z.array(z.string().regex(TOOL_ID_REGEX).describe('A NuGet package id, e.g. "dotnet-ef".'))
    .optional()
    .describe('.NET global tools to install with dotnet tool install -g, e.g. ["dotnet-ef", "dotnet-outdated-tool", "csharpier"]. Only the listed tools are managed.'),
  telemetryOptOut: z.boolean().optional()
    .describe('Turn off the usage data the dotnet CLI sends to Microsoft, by adding DOTNET_CLI_TELEMETRY_OPTOUT=1 to your shell startup file.'),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/dotnet/README.md' })
  .describe('Installs the .NET SDK (C#, F#, ASP.NET Core) in ~/.dotnet with Microsoft\'s install script, puts dotnet on your PATH, and installs .NET global tools like dotnet-ef.');

export type DotnetConfig = z.infer<typeof schema>;

const defaultConfig: Partial<DotnetConfig> = {
  sdkVersions: ['lts'],
  globalTools: [],
  telemetryOptOut: true,
}

const exampleLts: ExampleConfig = {
  title: '.NET LTS with Entity Framework tools',
  description: 'Install the newest long term support .NET SDK, the dotnet-ef command for database migrations, and turn off the CLI\'s usage data.',
  configs: [{
    type: 'dotnet',
    sdkVersions: ['lts'],
    globalTools: ['dotnet-ef'],
    telemetryOptOut: true,
  }],
}

const exampleTwoSdks: ExampleConfig = {
  title: 'Two .NET SDKs side by side',
  description: 'Keep .NET 8 for an older project next to the newest release, with VS Code and the C# Dev Kit extension.',
  configs: [
    {
      type: 'dotnet',
      sdkVersions: ['8.0', 'latest'],
      globalTools: ['dotnet-ef', 'csharpier'],
    },
    { type: 'vscode', extensions: ['ms-dotnettools.csdevkit'] },
  ],
}

export class DotnetResource extends Resource<DotnetConfig> {
  getSettings(): ResourceSettings<DotnetConfig> {
    return {
      id: 'dotnet',
      requires: { linux: ['curl'] },
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      parameterSettings: {
        sdkVersions: { stateful: new DotnetSdkVersionsParameter(), order: 1, primary: true, destroyItems: true },
        globalTools: { stateful: new DotnetGlobalToolsParameter(), order: 2, primary: true, destroyItems: true },
        telemetryOptOut: { type: 'boolean', canModify: true },
      },
      registry: {
        category: ResourceCategory.LANGUAGES_RUNTIMES,
        keywords: ['dotnet', 'csharp', 'c#', 'fsharp', 'aspnet', 'sdk', 'microsoft', 'nuget', 'entity-framework'],
        homepage: 'https://dotnet.microsoft.com',
        defaultConfig,
        exampleConfigs: {
          example1: exampleLts,
          example2: exampleTwoSdks,
        },
      },
    }
  }

  override async refresh(): Promise<Partial<DotnetConfig> | null> {
    if (!(await FileUtils.fileExists(DOTNET_BIN))) {
      return null;
    }

    // An SDK in ~/.dotnet that isn't on PATH yet (the install script was run by hand, or a CI image ships one) isn't
    // set up: create adds the startup file lines, and the install script skips SDKs that are already there.
    const rc = await readShellRcFiles();
    if (!DOTNET_ROOT_REGEX.test(rc) || !DOTNET_PATH_REGEX.test(rc)) {
      return null;
    }

    return { telemetryOptOut: TELEMETRY_REGEX.test(rc) };
  }

  override async create(plan: CreatePlan<DotnetConfig>): Promise<void> {
    const config = plan.desiredConfig;
    if (Utils.isLinux()) {
      await ensureIcu();
    }

    // The versions are installed by sdkVersions right after this. Without any, the newest LTS SDK is installed so that
    // dotnet exists.
    if (!config.sdkVersions || config.sdkVersions.length === 0) {
      await runInstallScript(INSTALL_SCRIPT_URL, {
        shell: 'bash',
        args: ['--channel', 'LTS', '--install-dir', DOTNET_ROOT, '--no-path'],
        env: DOTNET_ENV,
      });
    }

    const rc = await readShellRcFiles();
    const lines = [
      DOTNET_ROOT_REGEX.test(rc) ? undefined : DOTNET_ROOT_LINE,
      DOTNET_PATH_REGEX.test(rc) ? undefined : DOTNET_PATH_LINE,
      config.telemetryOptOut && !TELEMETRY_REGEX.test(rc) ? TELEMETRY_LINE : undefined,
    ].filter((l): l is string => Boolean(l));
    if (lines.length > 0) {
      await FileUtils.addAllToStartupFile(lines);
    }
  }

  override async modify(pc: ParameterChange<DotnetConfig>, _plan: ModifyPlan<DotnetConfig>): Promise<void> {
    if (pc.name === 'telemetryOptOut') {
      await (pc.newValue ? FileUtils.addToStartupFile(TELEMETRY_LINE) : removeFromShellRcFiles(TELEMETRY_REGEX));
    }
  }

  override async destroy(_plan: DestroyPlan<DotnetConfig>): Promise<void> {
    await removeFromShellRcFiles(DOTNET_PATH_REGEX);
    await removeFromShellRcFiles(DOTNET_ROOT_REGEX);
    await removeFromShellRcFiles(TELEMETRY_REGEX);

    Utils.log(`Removing ${DOTNET_ROOT} (the .NET SDKs, runtimes and global tools Codify installed). Your NuGet package cache in ~/.nuget is kept.`);
    await fs.rm(DOTNET_ROOT, { recursive: true, force: true });
  }
}

/**
 * .NET needs the ICU library for globalization on Linux. Desktop installs have it, minimal server and container images
 * often don't, and dotnet then refuses to start.
 */
async function ensureIcu(): Promise<void> {
  const $ = getPty();
  const { status } = await $.spawnSafe('sh -c "ls /usr/lib/libicuuc.so* /usr/lib64/libicuuc.so* /usr/lib/*/libicuuc.so* /lib/*/libicuuc.so* 2>/dev/null | grep -q ."');
  if (status === SpawnStatus.SUCCESS) {
    return;
  }

  Utils.log('Installing the ICU library, which .NET needs on Linux');
  await Utils.installViaPkgMgr('libicu', {
    [PackageManager.APT]: { packageName: 'libicu-dev' },
    [PackageManager.PACMAN]: { packageName: 'icu' },
  });
}

async function readShellRcFiles(): Promise<string> {
  const contents: string[] = [];
  for (const file of Utils.getShellRcFiles()) {
    if (await FileUtils.fileExists(file)) {
      contents.push(await fs.readFile(file, 'utf8'));
    }
  }

  return contents.join('\n');
}

async function removeFromShellRcFiles(regex: RegExp): Promise<void> {
  for (const file of Utils.getShellRcFiles()) {
    if ((await FileUtils.fileExists(file)) && regex.test(await fs.readFile(file, 'utf8'))) {
      await FileUtils.removeLineFromFile(file, regex);
    }
  }
}
