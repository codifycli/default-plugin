import {
  CreatePlan,
  ExampleConfig,
  FileUtils,
  getPty,
  ModifyPlan,
  ParameterChange,
  Resource,
  ResourceSettings,
  SpawnStatus,
  Utils,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { shellArg, shellArgs } from '../../utils/shell-escape.js';
import { hasSystemd } from '../ollama/ollama-server.js';
import {
  buildLaunchAgentPlist,
  buildSystemdUnit,
  DEFAULT_PORT,
  LAUNCH_AGENT_LABEL,
  parsePort,
  serveArgs,
  serviceEnvironment,
  ServiceOptions,
  SYSTEMD_UNIT_NAME,
} from './open-webui-service.js';

export const schema = z.object({
  port: z.number()
    .int()
    .min(1)
    .max(65_535)
    .optional()
    .describe('Port Open WebUI listens on, at http://localhost:<port>. Defaults to 8080.'),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/open-webui/README.md' })
  .describe('Installs Open WebUI, a ChatGPT-like chat app in the browser for models running in Ollama, and keeps it running in the background.');

export type OpenWebuiConfig = z.infer<typeof schema>;

/** Open WebUI needs Python 3.11 or 3.12. uv downloads it when it isn't installed. */
const PYTHON_VERSION = '3.12';

const DATA_DIR = path.join(os.homedir(), '.open-webui');
const LOG_FILE = path.join(DATA_DIR, 'open-webui.log');
const LAUNCH_AGENT_PATH = path.join(os.homedir(), 'Library', 'LaunchAgents', `${LAUNCH_AGENT_LABEL}.plist`);
const SYSTEMD_UNIT_PATH = path.join(os.homedir(), '.config', 'systemd', 'user', SYSTEMD_UNIT_NAME);

/** The first start sets up the database and downloads an embedding model. Usually under a minute. */
const STARTUP_TIMEOUT_MS = 10 * 60 * 1000;

/*
 * systemctl pipes long output (show-environment, status) through less when it runs in a terminal, and the plugin's
 * commands run in a pty: less waits for a key forever.
 */
const SYSTEMCTL = 'systemctl --user --no-pager';

const defaultConfig: Partial<OpenWebuiConfig> = {
  port: DEFAULT_PORT,
};

const exampleChat: ExampleConfig = {
  title: 'Chat with local models in the browser',
  description: 'Install Ollama with a model and Open WebUI, for a private ChatGPT-like chat at http://localhost:8080.',
  configs: [
    { type: 'ollama', models: ['llama3.2'] },
    { type: 'open-webui' },
  ],
};

const exampleFinetune: ExampleConfig = {
  title: 'Chat with a Hugging Face fine-tune',
  description: 'Import a fine-tune from Hugging Face into Ollama and chat with it in Open WebUI on port 3000.',
  configs: [
    { type: 'huggingface-cli' },
    { type: 'huggingface-cli-auth' },
    { type: 'ollama', huggingfaceModels: [{ repo: 'your-username/your-finetune', name: 'my-finetune' }] },
    { type: 'open-webui', port: 3000 },
  ],
};

export class OpenWebuiResource extends Resource<OpenWebuiConfig> {
  getSettings(): ResourceSettings<OpenWebuiConfig> {
    return {
      id: 'open-webui',
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      requires: ['uv'],
      dependencies: ['uv', 'ollama'],
      parameterSettings: {
        port: { canModify: true, default: DEFAULT_PORT, primary: true },
      },
      registry: {
        category: ResourceCategory.AI_TOOLS,
        keywords: ['chat', 'llm', 'ollama', 'chatgpt', 'webui', 'local-models'],
        homepage: 'https://openwebui.com',
        defaultConfig,
        exampleConfigs: {
          example1: exampleChat,
          example2: exampleFinetune,
        },
      },
    };
  }

  async refresh(): Promise<Partial<OpenWebuiConfig> | null> {
    const $ = getPty();
    const { status } = await $.spawnSafe('which open-webui');
    if (status !== SpawnStatus.SUCCESS) {
      return null;
    }

    const serviceFile = await fs.readFile(Utils.isMacOS() ? LAUNCH_AGENT_PATH : SYSTEMD_UNIT_PATH, 'utf8').catch(() => '');
    return { port: parsePort(serviceFile) ?? DEFAULT_PORT };
  }

  async create(plan: CreatePlan<OpenWebuiConfig>): Promise<void> {
    const $ = getPty();
    await $.spawn(`uv tool install --python ${PYTHON_VERSION} open-webui`, { interactive: true });
    await this.startService(plan.desiredConfig.port ?? DEFAULT_PORT);
  }

  async modify(_pc: ParameterChange<OpenWebuiConfig>, plan: ModifyPlan<OpenWebuiConfig>): Promise<void> {
    await this.stopService();
    await this.startService(plan.desiredConfig.port ?? DEFAULT_PORT);
  }

  async destroy(): Promise<void> {
    const $ = getPty();
    await this.stopService();
    await fs.rm(Utils.isMacOS() ? LAUNCH_AGENT_PATH : SYSTEMD_UNIT_PATH, { force: true });
    if (!Utils.isMacOS()) {
      await $.spawnSafe(`${SYSTEMCTL} daemon-reload`);
    }

    await $.spawn('uv tool uninstall open-webui', { interactive: true });
    Utils.log(`Kept your Open WebUI chats, users and settings in ${DATA_DIR}. Delete the folder to remove them.`);
  }

  private async startService(port: number): Promise<void> {
    const $ = getPty();
    const { data } = await $.spawn('uv tool dir --bin', { interactive: true });
    const binDir = data.trim().split('\n').at(-1)!.trim();
    const options: ServiceOptions = { bin: path.join(binDir, 'open-webui'), port, dataDir: DATA_DIR, logFile: LOG_FILE };

    await fs.mkdir(DATA_DIR, { recursive: true });

    if (Utils.isMacOS()) {
      await fs.mkdir(path.dirname(LAUNCH_AGENT_PATH), { recursive: true });
      await fs.writeFile(LAUNCH_AGENT_PATH, buildLaunchAgentPlist(options));
      await this.bootoutLaunchAgent();
      await $.spawn(`launchctl bootstrap gui/$(id -u) ${shellArg(LAUNCH_AGENT_PATH)}`);
    } else if (await hasSystemd() && (await $.spawnSafe(`${SYSTEMCTL} show-environment`)).status === SpawnStatus.SUCCESS) {
      await fs.mkdir(path.dirname(SYSTEMD_UNIT_PATH), { recursive: true });
      await fs.writeFile(SYSTEMD_UNIT_PATH, buildSystemdUnit(options));
      await $.spawn(`${SYSTEMCTL} daemon-reload`);
      await $.spawn(`${SYSTEMCTL} enable --now ${SYSTEMD_UNIT_NAME}`);
    } else {
      // WSL without systemd: run it in the background until the next restart.
      const env = Object.entries(serviceEnvironment(options)).map(([key, value]) => `${key}=${shellArg(value)}`).join(' ');
      await $.spawn(`cd ${shellArg(DATA_DIR)} && ${env} setsid nohup ${shellArgs(serveArgs(options))} >> ${shellArg(LOG_FILE)} 2>&1 < /dev/null &`);
      Utils.log('systemd is not running, so Open WebUI was started in the background. Start it again after a restart with `open-webui serve`.');
    }

    await this.waitUntilReady(port);
    Utils.log(`Open WebUI is running at http://localhost:${port}. The first account you create there is the admin.`);
  }

  private async waitUntilReady(port: number): Promise<void> {
    const deadline = Date.now() + STARTUP_TIMEOUT_MS;
    while (Date.now() < deadline) {
      // eslint-disable-next-line no-await-in-loop
      const ready = await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(5000) })
        .then((response) => response.ok)
        .catch(() => false);
      if (ready) {
        return;
      }

      // eslint-disable-next-line no-await-in-loop
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }

    const log = await fs.readFile(LOG_FILE, 'utf8').catch(() => '');
    throw new Error(`Open WebUI didn't start on port ${port} within ${STARTUP_TIMEOUT_MS / 60_000} minutes. The end of ${LOG_FILE}:\n${log.split('\n').slice(-30).join('\n')}`);
  }

  /*
   * launchctl bootout returns before launchd has finished stopping the server. A bootstrap right after it fails with
   * "Bootstrap failed: 5: Input/output error", so wait until launchd no longer knows the agent.
   */
  private async bootoutLaunchAgent(): Promise<void> {
    const $ = getPty();
    const target = `gui/$(id -u)/${LAUNCH_AGENT_LABEL}`;
    await $.spawnSafe(`launchctl bootout ${target}`);

    const deadline = Date.now() + 30_000;
    // eslint-disable-next-line no-await-in-loop
    while (Date.now() < deadline && (await $.spawnSafe(`launchctl print ${target} > /dev/null 2>&1`)).status === SpawnStatus.SUCCESS) {
      // eslint-disable-next-line no-await-in-loop
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }

  private async stopService(): Promise<void> {
    const $ = getPty();
    if (Utils.isMacOS()) {
      await this.bootoutLaunchAgent();
      return;
    }

    if (await FileUtils.fileExists(SYSTEMD_UNIT_PATH)) {
      await $.spawnSafe(`${SYSTEMCTL} disable --now ${SYSTEMD_UNIT_NAME}`);
    }

    // The brackets keep pkill from matching the shell that runs it
    await $.spawnSafe('pkill -f "open-webui [s]erve"');
  }
}
