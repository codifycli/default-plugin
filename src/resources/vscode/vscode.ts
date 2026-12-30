import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  FileUtils,
  PackageManager,
  Resource,
  ResourceSettings,
  Utils,
  getPty,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { SpawnStatus } from '../../utils/codify-spawn.js';
import { ExtensionsParameter } from './extensions-parameter.js';
import { SettingsParameter } from './settings-parameter.js';
import { assertSafeDoubleQuotedShellValue, shellArg } from '../../utils/shell-escape.js';
import { downloadFile } from '../../utils/download.js';
import { windowsFolders } from '../../utils/windows-paths.js';
import { VSCODE_WINGET_ID, isVscodeLauncher, vscodeCodeCmdCandidates, vscodeUserInstallDir } from './vscode-windows.js';

const VSCODE_APPLICATION_NAME = 'Visual Studio Code.app';
const DOWNLOAD_URL = (platform: string) => `https://update.code.visualstudio.com/latest/${platform}/stable`;

const UNSUPPORTED_DISTRO = 'Unsupported Linux distribution. VS Code is installed on Debian-based (Ubuntu, Debian, Mint), Red Hat-based (RHEL, CentOS, Fedora) and Arch-based (Arch, Manjaro, EndeavourOS) systems.';

/** Where Microsoft's tarball is unpacked on Arch, with `code` linked into /usr/local/bin (the AUR package's layout). */
export const ARCH_INSTALL_DIR = '/opt/visual-studio-code';
const ARCH_CODE_LINK = '/usr/local/bin/code';
/**
 * The libraries Microsoft's build loads (the dependencies of the visual-studio-code-bin AUR package). A desktop install
 * has most of them, a minimal one doesn't, and `code` then fails with "error while loading shared libraries".
 */
export const ARCH_RUNTIME_PACKAGES = ['alsa-lib', 'gtk3', 'libsecret', 'libxkbfile', 'nss'];
const ARCH_DESKTOP_FILE = path.join(os.homedir(), '.local/share/applications/code.desktop');

export function archDesktopEntry(): string {
  return [
    '[Desktop Entry]',
    'Name=Visual Studio Code',
    'Comment=Code Editing. Redefined.',
    'GenericName=Text Editor',
    `Exec=${ARCH_INSTALL_DIR}/code %F`,
    `Icon=${ARCH_INSTALL_DIR}/resources/app/resources/linux/code.png`,
    'Type=Application',
    'StartupNotify=false',
    'StartupWMClass=Code',
    'Categories=TextEditor;Development;IDE;',
    'MimeType=text/plain;inode/directory;',
    '',
  ].join('\n');
}

function defaultDirectory(): string {
  if (Utils.isMacOS()) {
    return '/Applications';
  }

  // Not used on Windows and Linux. On Windows it says where the user installer puts VS Code
  return Utils.isWindows()
    ? vscodeUserInstallDir(windowsFolders())
    : path.join(os.homedir(), '.local', 'bin');
}

function getVscodeBinDir(directory: string): string {
  return path.join(directory, VSCODE_APPLICATION_NAME, 'Contents', 'Resources', 'app', 'bin');
}

function getVscodePathExport(binDir: string): string {
  // Written to the shell RC inside double quotes (kept as is so existing lines still match on destroy)
  assertSafeDoubleQuotedShellValue(binDir, 'VS Code directory');
  return `export PATH="${binDir}:$PATH"`;
}

const schema = z.object({
  directory: z
    .string()
    .describe('Directory to install VS Code into, on macOS. Defaults to /Applications.')
    .optional(),
  extensions: z
    .array(z.string())
    .describe('VS Code extensions to install, e.g. ["ms-python.python", "eamodio.gitlens"].')
    .optional(),
  settings: z
    .record(z.string(), z.unknown())
    .describe('Settings to merge into VS Code\'s settings.json. Keys you don\'t list are kept.')
    .optional(),
});

export type VscodeConfig = z.infer<typeof schema>;

const defaultConfig: Partial<VscodeConfig> = {
  extensions: [],
};

const examplePython: ExampleConfig = {
  title: 'Python development setup',
  description: 'Install VS Code with Python, Pylance, and GitLens extensions and common editor settings.',
  configs: [{
    type: 'vscode',
    extensions: ['ms-python.python', 'ms-python.vscode-pylance', 'eamodio.gitlens'],
    settings: { 'editor.fontSize': 14, 'editor.formatOnSave': true },
  }],
};

const exampleCustomEditor: ExampleConfig = {
  title: 'VS Code with custom editor settings',
  description: 'Install VS Code with Vim keybindings, GitHub Copilot, and a custom editor font.',
  configs: [{
    type: 'vscode',
    extensions: ['vscodevim.vim', 'github.copilot'],
    settings: {
      'editor.fontFamily': 'JetBrains Mono',
      'editor.fontSize': 15,
      'editor.tabSize': 2,
      'editor.formatOnSave': true,
    },
  }],
};

export class VscodeResource extends Resource<VscodeConfig> {
  getSettings(): ResourceSettings<VscodeConfig> {
    return {
      id: 'vscode',
      requires: { linux: ['unzip'] },
      description: 'Installs Visual Studio Code, Microsoft\'s free code editor, and manages its extensions and settings.json.',
      operatingSystems: [OS.Darwin, OS.Linux, OS.Windows],
      schema,
      parameterSettings: {
        directory: {
          type: 'directory',
          default: defaultDirectory(),
        },
        extensions: { stateful: new ExtensionsParameter(), order: 1 },
        settings: { stateful: new SettingsParameter(), order: 2 },
      },
      registry: {
        category: ResourceCategory.EDITORS_IDES,
        keywords: ['visual-studio-code', 'editor', 'microsoft'],
        homepage: 'https://code.visualstudio.com',
        alternatives: ['cursor'],
        defaultConfig,
        exampleConfigs: {
          example1: examplePython,
          example2: exampleCustomEditor,
        },
      },
    };
  }

  override async refresh(parameters: Partial<VscodeConfig>): Promise<Partial<VscodeConfig> | null> {
    const directory = parameters.directory!;
    const isInstalled = await this.isVscodeInstalled(directory);
    if (!isInstalled) {
      return null;
    }
    return parameters;
  }

  override async create(plan: CreatePlan<VscodeConfig>): Promise<void> {
    if (Utils.isMacOS()) {
      await this.installMacOS(plan);
    } else if (Utils.isLinux()) {
      await this.installLinux(plan);
    } else if (Utils.isWindows()) {
      // The user installer: no administrator rights, adds code to the user's Path
      await Utils.installViaPkgMgr(VSCODE_WINGET_ID, { [PackageManager.WINGET]: { flags: ['--scope', 'user'] } }, PackageManager.WINGET);
    } else {
      throw new Error('Unsupported operating system');
    }
  }

  override async destroy(plan: DestroyPlan<VscodeConfig>): Promise<void> {
    const $ = getPty();
    const { directory } = plan.currentConfig;

    if (Utils.isMacOS()) {
      const binDir = getVscodeBinDir(directory!);
      await FileUtils.removeLineFromShellRc(getVscodePathExport(binDir));

      const location = path.join(directory!, VSCODE_APPLICATION_NAME);
      await $.spawn(`rm -rf ${shellArg(location)}`);
    } else if (Utils.isLinux()) {
      if (Utils.isDebianBased()) {
        await $.spawnSafe('apt-get remove code -y', { requiresRoot: true });
      } else if (Utils.isRedhatBased()) {
        await $.spawnSafe('dnf remove code -y', { requiresRoot: true });
      } else if (Utils.isArchBased()) {
        await $.spawnSafe(`rm -rf ${shellArg(ARCH_INSTALL_DIR)} ${shellArg(ARCH_CODE_LINK)}`, { requiresRoot: true });
        await fs.rm(ARCH_DESKTOP_FILE, { force: true });
      } else {
        throw new Error(UNSUPPORTED_DISTRO);
      }

      await $.spawnSafe(`rm -rf ${shellArg(path.join(os.homedir(), '.config/Code'))}`);
      await $.spawnSafe(`rm -rf ${shellArg(path.join(os.homedir(), '.vscode'))}`);
    } else if (Utils.isWindows()) {
      // winget uninstalls whichever install it finds (for this user or for every user)
      await Utils.uninstallViaPkgMgr(VSCODE_WINGET_ID, undefined, PackageManager.WINGET);
      const folders = windowsFolders();
      await fs.rm(path.win32.join(folders.appData, 'Code'), { recursive: true, force: true });
      await fs.rm(path.win32.join(folders.userProfile, '.vscode'), { recursive: true, force: true });
    } else {
      throw new Error('Unsupported operating system');
    }
  }

  private async isVscodeInstalled(directory: string): Promise<boolean> {
    if (Utils.isMacOS()) {
      try {
        const files = await fs.readdir(directory);
        return files.includes(VSCODE_APPLICATION_NAME);
      } catch {
        return false;
      }
    }

    if (Utils.isLinux()) {
      const $ = getPty();
      const result = await $.spawnSafe('which code');
      return result.status === SpawnStatus.SUCCESS;
    }

    if (Utils.isWindows()) {
      for (const candidate of vscodeCodeCmdCandidates(windowsFolders())) {
        if (await FileUtils.fileExists(candidate)) {
          return true;
        }
      }

      // Installed somewhere else (a custom folder): its code.cmd is on the Path
      const $ = getPty();
      const result = await $.spawnSafe('(Get-Command code.cmd -ErrorAction Stop).Source');
      return result.status === SpawnStatus.SUCCESS && isVscodeLauncher(result.data);
    }

    return false;
  }

  private async installMacOS(plan: CreatePlan<VscodeConfig>): Promise<void> {
    const $ = getPty();
    const temporaryDir = await fs.mkdtemp(path.join(os.tmpdir(), 'vscode-'));

    try {
      await downloadFile(DOWNLOAD_URL('darwin-universal'), path.join(temporaryDir, 'vscode.zip'), {
        headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/88.0.4324.182 Safari/537.36' },
      });
      await $.spawn('unzip -q vscode.zip', { cwd: temporaryDir });

      const { directory } = plan.desiredConfig;
      await $.spawn(`mv ${shellArg(VSCODE_APPLICATION_NAME)} ${shellArg(directory!)}`, { cwd: temporaryDir });
    } finally {
      await $.spawn(`rm -rf ${shellArg(temporaryDir)}`);
    }

    // Add the VS Code CLI bin dir to PATH in the shell RC so `code` is available in new terminals.
    // See: https://code.visualstudio.com/docs/setup/mac#_launching-from-the-command-line
    const binDir = getVscodeBinDir(plan.desiredConfig.directory!);
    await FileUtils.addToShellRc(getVscodePathExport(binDir));
  }

  private async installLinux(_plan: CreatePlan<VscodeConfig>): Promise<void> {
    const $ = getPty();
    const isArm = await Utils.isArmArch();

    if (Utils.isDebianBased()) {
      const downloadLink = DOWNLOAD_URL(isArm ? 'linux-deb-arm64' : 'linux-deb-x64');
      const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'vscode-'));
      const vscodeDebPath = path.join(tmpDir, 'vscode.deb');

      try {
        await downloadFile(downloadLink, vscodeDebPath);
        await $.spawn('apt-get update -y', { requiresRoot: true, env: { DEBIAN_FRONTEND: 'noninteractive' } });
        await $.spawn('debconf-set-selections <<< "code code/add-microsoft-repo boolean true"', { requiresRoot: true });
        await $.spawn('apt-get install ./vscode.deb -y --fix-missing', { cwd: tmpDir, requiresRoot: true, env: { DEBIAN_FRONTEND: 'noninteractive', NEEDRESTART_MODE: 'a' } });
      } finally {
        await fs.rm(tmpDir, { recursive: true, force: true });
      }

      return;
    }

    if (Utils.isRedhatBased()) {
      await $.spawn('rpm --import https://packages.microsoft.com/keys/microsoft.asc &&\n' +
        'echo -e "[code]\\nname=Visual Studio Code\\nbaseurl=https://packages.microsoft.com/yumrepos/vscode\\nenabled=1\\nautorefresh=1\\ntype=rpm-md\\ngpgcheck=1\\ngpgkey=https://packages.microsoft.com/keys/microsoft.asc" | tee /etc/yum.repos.d/vscode.repo > /dev/null', { requiresRoot: true });
      await $.spawn('dnf check-update && dnf install code -y', { requiresRoot: true, env: { DEBIAN_FRONTEND: 'noninteractive' } });
      return;
    }

    if (Utils.isArchBased()) {
      await this.installArch(isArm);
      return;
    }

    throw new Error(UNSUPPORTED_DISTRO);
  }

  /**
   * Arch's repositories only have Code - OSS (`code`), which uses Open VSX instead of Microsoft's extension
   * marketplace. So install Microsoft's build from its tarball, like the visual-studio-code-bin AUR package does.
   */
  private async installArch(isArm: boolean): Promise<void> {
    const $ = getPty();
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'vscode-'));
    const tarball = path.join(tmpDir, 'vscode.tar.gz');

    // Shared with other apps, so they stay installed when VS Code is removed
    await Utils.installViaPkgMgr(ARCH_RUNTIME_PACKAGES.join(' '), undefined, PackageManager.PACMAN);

    try {
      await downloadFile(DOWNLOAD_URL(isArm ? 'linux-arm64' : 'linux-x64'), tarball);
      await $.spawn(`rm -rf ${shellArg(ARCH_INSTALL_DIR)} && mkdir -p ${shellArg(ARCH_INSTALL_DIR)}`, { requiresRoot: true });
      // The tarball holds one VSCode-linux-<arch> directory
      await $.spawn(`tar -xzf ${shellArg(tarball)} -C ${shellArg(ARCH_INSTALL_DIR)} --strip-components=1`, { requiresRoot: true });
      await $.spawn(`ln -sf ${shellArg(`${ARCH_INSTALL_DIR}/bin/code`)} ${shellArg(ARCH_CODE_LINK)}`, { requiresRoot: true });
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }

    // So VS Code shows up in the application launcher
    await fs.mkdir(path.dirname(ARCH_DESKTOP_FILE), { recursive: true });
    await fs.writeFile(ARCH_DESKTOP_FILE, archDesktopEntry());
  }

}
