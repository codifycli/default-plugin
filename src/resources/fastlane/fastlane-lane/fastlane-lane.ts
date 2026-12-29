import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  ModifyPlan,
  ParameterChange,
  Resource,
  ResourceSettings,
  Utils,
  getPty,
  untildify,
  z,
} from '@codifycli/plugin-core';
import { RefreshContext } from '@codifycli/plugin-core/src/resource/resource.js';
import { OS, ResourceCategory } from '@codifycli/schemas';
import crypto from 'node:crypto';
import { existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { redeploySchema, withRedeploy } from '../../../utils/redeploy.js';
import { shellArgs } from '../../../utils/shell-escape.js';
import { exampleTestFlightSetup } from '../../app-store-connect/examples.js';
import { exampleFirebaseDistribution } from '../../firebase/examples.js';
import { FASTLANE_ENV, LANE_REGEX, assertRubyForFastlane, laneFolder } from '../fastlane-utils.js';

/** Where Codify remembers which lanes it ran, so a lane runs once unless redeploy is set */
const RUNS_DIR = path.join(os.homedir(), '.codify', 'fastlane-lanes');

export const schema = z
  .object({
    directory: z
      .string()
      .describe('The project folder. For Flutter, the project root works: a lane starting with ios or android runs in that folder when fastlane is there.'),
    lane: z
      .string()
      .regex(LANE_REGEX)
      .describe('The lane to run, with its platform (e.g. "ios testflight", "android firebase", the lanes fastlane-project adds).'),
    redeploy: redeploySchema,
  })
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/fastlane/fastlane-lane/README.md' })
  .describe('Runs a fastlane lane with Bundler (bundle exec fastlane), for example to upload a build to TestFlight or Firebase App Distribution. It runs once, and again on every apply with redeploy.');

export type FastlaneLaneConfig = z.infer<typeof schema>;

const defaultConfig: Partial<FastlaneLaneConfig> = {
  directory: '<Replace me here!>',
  lane: 'ios testflight',
};

export class FastlaneLaneResource extends Resource<FastlaneLaneConfig> {
  getSettings(): ResourceSettings<FastlaneLaneConfig> {
    return {
      id: 'fastlane-lane',
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      dependencies: [
        'fastlane-project', 'app-store-connect-api-key', 'app-store-connect-app', 'firebase-auth', 'firebase-app',
        'xcodes', 'android-cli', 'jenv', 'java', 'project-install',
      ],
      parameterSettings: {
        directory: { type: 'directory' },
        redeploy: { type: 'boolean', canModify: true },
      },
      allowMultiple: {
        identifyingParameters: ['directory', 'lane'],
      },
      import: {
        disabled: true,
      },
      registry: {
        category: ResourceCategory.MOBILE_DEVELOPMENT,
        keywords: ['fastlane', 'deploy', 'testflight', 'firebase', 'app-distribution', 'release', 'ci'],
        homepage: 'https://docs.fastlane.tools/advanced/lanes/',
        defaultConfig,
        exampleConfigs: {
          example1: exampleTestFlightSetup,
          example2: exampleFirebaseDistribution,
        },
      },
    };
  }

  async refresh(
    parameters: Partial<FastlaneLaneConfig>,
    context: RefreshContext<FastlaneLaneConfig>,
  ): Promise<Partial<FastlaneLaneConfig> | null> {
    const { directory, lane } = parameters;
    if (!directory || !lane) {
      return null;
    }

    const ran = await exists(runFile(directory, lane));
    return withRedeploy(ran ? { directory, lane } : null, parameters.redeploy, context.commandType);
  }

  async create(plan: CreatePlan<FastlaneLaneConfig>): Promise<void> {
    await this.run(plan.desiredConfig);
  }

  async modify(pc: ParameterChange<FastlaneLaneConfig>, plan: ModifyPlan<FastlaneLaneConfig>): Promise<void> {
    if (pc.name === 'redeploy' && plan.desiredConfig.redeploy) {
      await this.run(plan.desiredConfig);
    }
  }

  // A build that was uploaded stays uploaded: only Codify's note that the lane ran is removed
  async destroy(plan: DestroyPlan<FastlaneLaneConfig>): Promise<void> {
    await fs.rm(runFile(plan.currentConfig.directory, plan.currentConfig.lane), { force: true });
  }

  private async run({ directory, lane }: FastlaneLaneConfig): Promise<void> {
    if (lane.startsWith('ios ') && !Utils.isMacOS()) {
      throw new Error(`fastlane-lane: "${lane}" builds an iOS app, which needs Xcode on a Mac.`);
    }

    const root = untildify(directory);
    const folder = laneFolder(root, lane, (f) => existsSync(path.join(f, 'fastlane')));
    if (!existsSync(path.join(folder, 'fastlane'))) {
      throw new Error(`fastlane-lane: no fastlane folder in ${root}${lane.includes(' ') ? ` or ${path.join(root, lane.split(' ')[0])}` : ''}. Add a fastlane-project resource for it.`);
    }

    await assertRubyForFastlane(folder);
    const command = existsSync(path.join(folder, 'Gemfile')) ? 'bundle exec fastlane' : 'fastlane';
    // stdin: fastlane and xcodebuild sometimes need an answer (a keychain password, a new license to accept)
    await getPty().spawn(`${command} ${shellArgs(lane.split(' '))}`, { cwd: folder, env: FASTLANE_ENV, interactive: true, stdin: true });

    await fs.mkdir(RUNS_DIR, { recursive: true });
    await fs.writeFile(runFile(directory, lane), `${JSON.stringify({ directory: root, lane, ranAt: new Date().toISOString() })}\n`);
  }
}

function runFile(directory: string, lane: string): string {
  const hash = crypto.createHash('sha256').update(`${path.resolve(untildify(directory))}\n${lane}`).digest('hex').slice(0, 16);
  return path.join(RUNS_DIR, `${hash}.json`);
}

async function exists(file: string): Promise<boolean> {
  try {
    await fs.access(file);
    return true;
  } catch {
    return false;
  }
}
