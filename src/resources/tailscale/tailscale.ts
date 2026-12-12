import {
  CodifyCliSender,
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  ModifyPlan,
  ParameterChange,
  Resource,
  ResourceSettings,
  SpawnOptions,
  SpawnStatus,
  Utils,
  getPty,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { downloadFile, runInstallScript } from '../../utils/download.js';
import { FileUtils } from '../../utils/file-utils.js';
import { hasSystemd, setAutoStart } from '../../utils/services.js';
import { shellArg } from '../../utils/shell-escape.js';
import { waitPrompt } from '../../utils/wait-prompt.js';
import {
  HOSTNAME_REGEX,
  LINUX_REPOSITORY_FILES,
  MAC_APP_PATH,
  MAC_CLI_ENV,
  MAC_CLI_PATH,
  STABLE_TRACK_URL,
  TailscaleSettings,
  linuxOnlySettings,
  macZipUrl,
  parseBackendState,
  parsePrefs,
  setFlags,
} from './tailscale-utils.js';

export const schema = z.object({
  connect: z.boolean().optional()
    .describe('Sign this computer in to your Tailscale network (tailscale up). Without an authKey it prints a link to open in a browser. Defaults to true. false leaves the sign-in as it is.'),
  authKey: z.string().optional()
    .describe('An auth key from the Tailscale admin console (Settings, Keys) to sign in without a browser, for servers and VMs. Only used when signing in.'),
  hostname: z.string().regex(HOSTNAME_REGEX).optional()
    .describe('The name this computer has on your Tailscale network, e.g. "work-laptop". Letters, digits and dashes. Empty uses the computer\'s own name.'),
  acceptRoutes: z.boolean().optional()
    .describe('Reach the subnets other devices advertise, such as a home or office network behind a Tailscale subnet router (--accept-routes).'),
  ssh: z.boolean().optional()
    .describe('Linux only. Run a Tailscale SSH server, so devices your access rules allow can SSH in without SSH keys (--ssh).'),
  operator: z.boolean().optional()
    .describe('Linux only. Let your user run tailscale commands (up, down, set) without sudo (--operator).'),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/tailscale/README.md' })
  .describe('Installs Tailscale, a VPN that connects your computers, servers and phones into one private network, starts it and signs this computer in.');

export type TailscaleConfig = z.infer<typeof schema>;

const defaultConfig: Partial<TailscaleConfig> = {
  connect: true,
}

const exampleLaptop: ExampleConfig = {
  title: 'Laptop on your tailnet',
  description: 'Install Tailscale, give the laptop a clear name and reach the home network behind your subnet router.',
  configs: [{
    type: 'tailscale',
    connect: true,
    hostname: 'work-laptop',
    acceptRoutes: true,
  }]
}

const exampleServer: ExampleConfig = {
  title: 'Linux server with Tailscale SSH',
  description: 'Sign a Linux server in with an auth key and turn on Tailscale SSH, so you can log in from your laptop without SSH keys.',
  configs: [{
    type: 'tailscale',
    os: ['linux'],
    authKey: '<Replace me here!>',
    hostname: 'home-server',
    ssh: true,
    operator: true,
  }]
}

/** false means "don't care": Codify never signs a computer out because of this setting */
const connectedIsEqual = (desired: unknown, current: unknown) => desired === false || Boolean(current);

export class TailscaleResource extends Resource<TailscaleConfig> {
  getSettings(): ResourceSettings<TailscaleConfig> {
    return {
      id: 'tailscale',
      requires: { linux: ['curl'] },
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      parameterSettings: {
        connect: { type: 'boolean', default: true, canModify: true, isEqual: connectedIsEqual },
        authKey: { isSensitive: true, setting: true },
        hostname: { canModify: true, primary: true },
        acceptRoutes: { type: 'boolean', canModify: true, primary: true },
        ssh: { type: 'boolean', canModify: true },
        operator: { type: 'boolean', canModify: true },
      },
      registry: {
        category: ResourceCategory.UTILITIES,
        keywords: ['vpn', 'wireguard', 'tailnet', 'mesh', 'remote-access', 'ssh', 'network'],
        homepage: 'https://tailscale.com',
        defaultConfig,
        exampleConfigs: {
          example1: exampleLaptop,
          example2: exampleServer,
        },
      },
    }
  }

  override async refresh(): Promise<Partial<TailscaleConfig> | null> {
    if (!(await this.isInstalled())) {
      return null;
    }

    // The CLI talks to the daemon (the app on macOS). If it isn't running, nothing but the install can be read.
    if (!(await this.isDaemonStarted())) {
      return { connect: false };
    }

    const $ = getPty();
    const options = this.cliOptions();
    const status = await $.spawnSafe(this.cli('status --json --peers=false'), options);
    const prefs = await $.spawnSafe(this.cli('debug prefs'), options);

    const settings = prefs.status === SpawnStatus.SUCCESS ? parsePrefs(prefs.data, username()) : null;
    return {
      connect: status.status === SpawnStatus.SUCCESS && parseBackendState(status.data) === 'Running',
      ...(settings ?? {}),
    };
  }

  override async create(plan: CreatePlan<TailscaleConfig>): Promise<void> {
    const config = plan.desiredConfig;
    this.assertSupported(config);

    await (Utils.isMacOS() ? this.installOnMacOs() : this.installOnLinux());

    const settings = pickSettings(config);
    const connect = config.connect !== false;
    if (!connect && setFlags(settings, username()).length === 0) {
      return;
    }

    await this.ensureRunning();
    await this.set(settings);
    if (connect) {
      await this.up(config.authKey);
    }
  }

  override async modify(pc: ParameterChange<TailscaleConfig>, plan: ModifyPlan<TailscaleConfig>): Promise<void> {
    if (pc.name === 'authKey') {
      return;
    }

    this.assertSupported(plan.desiredConfig);
    await this.ensureRunning();

    if (pc.name === 'connect') {
      if (pc.newValue) {
        await this.up(plan.desiredConfig.authKey);
      }

      return;
    }

    const value = pc.name === 'hostname' ? (pc.newValue ?? '') : Boolean(pc.newValue);
    await this.set({ [pc.name]: value });
  }

  override async destroy(_plan: DestroyPlan<TailscaleConfig>): Promise<void> {
    const $ = getPty();
    // Signing out first expires this computer's key, so a removed install can't be used to reach the tailnet
    if (await this.isDaemonStarted()) {
      await $.spawnSafe(this.cli('logout'), this.cliOptions(true));
    }

    await (Utils.isMacOS() ? this.uninstallOnMacOs() : this.uninstallOnLinux());
  }

  // ── Install ────────────────────────────────────────────────────────────────

  private async installOnMacOs(): Promise<void> {
    const $ = getPty();
    const { status } = await $.spawnSafe('which tailscaled', { interactive: true });
    if (status === SpawnStatus.SUCCESS) {
      throw new Error('The open source tailscaled is installed on this Mac (usually from Homebrew). Tailscale says not to run it next to the Tailscale app, so Codify won\'t install the app. Uninstall tailscaled first (brew uninstall tailscale), or keep using it and remove the tailscale resource from your config.');
    }

    const temporaryDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-tailscale-'));
    try {
      const listing = path.join(temporaryDir, 'stable.html');
      await downloadFile(STABLE_TRACK_URL, listing);
      const url = macZipUrl(await fs.readFile(listing, 'utf8'));
      if (!url) {
        throw new Error(`Couldn't find the Tailscale app for macOS on ${STABLE_TRACK_URL}. Install it from https://tailscale.com/download/mac and apply again.`);
      }

      const zip = path.join(temporaryDir, 'Tailscale.zip');
      await downloadFile(url, zip);
      await $.spawn(`ditto -x -k ${shellArg(zip)} ${shellArg(temporaryDir)}`);
      await $.spawn(`ditto ${shellArg(path.join(temporaryDir, 'Tailscale.app'))} ${shellArg(MAC_APP_PATH)}`, { requiresRoot: true });
    } finally {
      await fs.rm(temporaryDir, { recursive: true, force: true });
    }
  }

  private async installOnLinux(): Promise<void> {
    await (Utils.isArchBased()
      ? Utils.installViaPkgMgr('tailscale')
      // Adds Tailscale's apt or dnf repository and installs from it, so updates come with the system's
      : runInstallScript('https://tailscale.com/install.sh', { requiresRoot: true }));

    if (await hasSystemd()) {
      await setAutoStart({ systemd: 'tailscaled' }, true);
    } else {
      Utils.log('systemd isn\'t running on this machine, so Codify can\'t start tailscaled. Start it yourself (sudo tailscaled &) and apply again to sign in.');
    }
  }

  private async uninstallOnMacOs(): Promise<void> {
    const $ = getPty();
    await $.spawnSafe('killall Tailscale');
    await $.spawn(`rm -rf ${shellArg(MAC_APP_PATH)}`, { requiresRoot: true });
    Utils.log('Removed the Tailscale app. Restart your Mac to unload its network extension. The device stays listed in the Tailscale admin console until you remove it there.');
  }

  private async uninstallOnLinux(): Promise<void> {
    const $ = getPty();
    await setAutoStart({ systemd: 'tailscaled' }, false);
    await Utils.uninstallViaPkgMgr('tailscale');
    await $.spawnSafe(`rm -f ${LINUX_REPOSITORY_FILES.map((f) => shellArg(f)).join(' ')}`, { requiresRoot: true });
    Utils.log('Keeping /var/lib/tailscale (the signed-out state of this machine). The device stays listed in the Tailscale admin console until you remove it there.');
  }

  // ── Talking to the daemon ──────────────────────────────────────────────────

  private async isInstalled(): Promise<boolean> {
    if (Utils.isMacOS()) {
      return FileUtils.fileExists(MAC_CLI_PATH);
    }

    const { status } = await getPty().spawnSafe('which tailscale');
    return status === SpawnStatus.SUCCESS;
  }

  /**
   * A tailscale command. On macOS the CLI waits without end when the app's network extension isn't running (not yet
   * allowed, or the app was quit), so it gets a time limit in seconds (perl's alarm: macOS has no timeout command).
   */
  private cli(args: string, seconds = 10): string {
    if (!Utils.isMacOS()) {
      return `tailscale ${args}`;
    }

    const command = `${shellArg(MAC_CLI_PATH)} ${args}`;
    return seconds > 0 ? `perl -e 'alarm shift; exec @ARGV or exit 1' ${seconds} ${command}` : command;
  }

  /**
   * macOS: whether the app runs (its network extension only runs while the app does). On Linux the CLI fails right away
   * when tailscaled isn't running, so there is nothing to check first.
   */
  private async isDaemonStarted(): Promise<boolean> {
    if (!Utils.isMacOS()) {
      return true;
    }

    const { status } = await getPty().spawnSafe('pgrep -xq Tailscale');
    return status === SpawnStatus.SUCCESS;
  }

  /** The Linux CLI needs root to change settings until an operator is set. The macOS app checks nothing. */
  private cliOptions(requiresRoot = false): SpawnOptions {
    return Utils.isMacOS() ? { env: MAC_CLI_ENV } : { requiresRoot };
  }

  private async isReachable(): Promise<boolean> {
    const { status } = await getPty().spawnSafe(this.cli('status --json --peers=false'), this.cliOptions());
    return status === SpawnStatus.SUCCESS;
  }

  /**
   * On Linux the daemon is a systemd service started at install. On macOS it's the app, which needs its network
   * extension and VPN configuration allowed in dialogs the first time it opens.
   */
  private async ensureRunning(): Promise<void> {
    if (!Utils.isMacOS() || (await this.isReachable())) {
      return;
    }

    await getPty().spawnSafe('open -g -a Tailscale');
    if (await this.waitUntilReachable(15)) {
      return;
    }

    await CodifyCliSender.requestPressKeyToContinuePrompt(waitPrompt({
      title: 'Allow Tailscale to run',
      message: 'Tailscale just opened. Click Allow when macOS asks to add VPN configurations, and turn on Tailscale under System Settings, General, Login Items & Extensions, Network Extensions if it asks for that too. Then come back here.',
    }));

    if (!(await this.waitUntilReachable(30))) {
      throw new Error('The Tailscale app isn\'t answering. Open Tailscale from your Applications folder, allow its network extension and VPN configuration, then apply again.');
    }
  }

  private async waitUntilReachable(seconds: number): Promise<boolean> {
    for (let i = 0; i < seconds; i++) {
      // eslint-disable-next-line no-await-in-loop
      if (await this.isReachable()) {
        return true;
      }

      // eslint-disable-next-line no-await-in-loop
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }

    return false;
  }

  private async set(settings: TailscaleSettings): Promise<void> {
    const flags = setFlags(settings, username());
    if (flags.length === 0) {
      return;
    }

    await getPty().spawn(this.cli(`set ${flags.join(' ')}`, 60), this.cliOptions(true));
  }

  private async up(authKey?: string): Promise<void> {
    const $ = getPty();
    const { data } = await $.spawnSafe(this.cli('status --json --peers=false'), this.cliOptions());
    if (parseBackendState(data) === 'Running') {
      return;
    }

    // Settings were already applied with tailscale set, so up only signs in. Without a key it prints a login link
    // and waits until it's opened, so the user gets the terminal.
    const keyFlag = authKey ? ` --auth-key=${shellArg(authKey)}` : '';
    // No time limit: it waits for the user to open the login link
    await $.spawn(this.cli(`up${keyFlag}`, 0), { ...this.cliOptions(true), stdin: !authKey });
  }

  private assertSupported(config: Partial<TailscaleConfig>): void {
    const unsupported = linuxOnlySettings(pickSettings(config));
    if (Utils.isMacOS() && unsupported.length > 0) {
      throw new Error(`${unsupported.join(' and ')} only work on Linux: the Tailscale app for macOS can't run a Tailscale SSH server and has no operator. Remove them from the macOS config (or add "os": ["linux"] to the block).`);
    }
  }
}

function pickSettings(config: Partial<TailscaleConfig>): TailscaleSettings {
  return {
    hostname: config.hostname,
    acceptRoutes: config.acceptRoutes,
    ssh: config.ssh,
    operator: config.operator,
  };
}

function username(): string {
  return os.userInfo().username;
}
