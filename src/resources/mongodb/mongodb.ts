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
import path from 'node:path';

import { aptSourceExists, debArchitecture, removeRootFiles, writeRootFile } from '../browsers/linux-install.js';
import { downloadFile } from '../../utils/download.js';
import { ServiceRef, isAutoStartEnabled, isServiceRunning, restartService, setAutoStart, waitFor } from '../../utils/services.js';
import { shellArg } from '../../utils/shell-escape.js';
import {
  APT_SOURCES_PATH,
  BREW_DEPENDENCIES,
  CODIFY_MARKER,
  DEFAULT_MONGODB_PORT,
  DEFAULT_MONGODB_VERSION,
  LINUX_CONFIG_PATH,
  LINUX_PACKAGE,
  LINUX_SERVER_PACKAGE,
  LINUX_SERVICE,
  MONGODB_VERSIONS,
  RPM_REPO_PATH,
  aptKeyPath,
  aptPackagesUrl,
  aptRepositories,
  aptSources,
  BREW_TAP,
  brewTapFormula,
  findBrewFormula,
  indexHasPackage,
  keyUrl,
  parseOsRelease,
  readConfigPort,
  releaseSeries,
  rpmReleases,
  rpmRepoFile,
  rpmRepodataUrl,
  setConfigPort,
} from './mongodb-utils.js';

export const schema = z
  .object({
    version: z
      .enum(MONGODB_VERSIONS)
      .optional()
      .describe('The MongoDB release series to install: "8.0" (the default, the current long term release) or "7.0". Changing it reinstalls MongoDB and keeps your data, but a newer server\'s data files can\'t be opened by an older one.'),
    port: z
      .number()
      .int()
      .min(1)
      .max(65_535)
      .optional()
      .describe(`Port the server listens on (net.port in mongod.conf). Defaults to ${DEFAULT_MONGODB_PORT}.`),
    autoStart: z
      .boolean()
      .optional()
      .describe('Run the server in the background and start it with the computer (brew services on macOS, systemd on Linux). Defaults to true.'),
  })
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/mongodb/README.md' })
  .describe('Installs MongoDB Community Server, the document database, from MongoDB\'s own Homebrew tap or apt and dnf repositories, with the mongosh shell and the database tools (mongodump, mongorestore), and runs it in the background.');

export type MongoDbConfig = z.infer<typeof schema>;

const defaultConfig: Partial<MongoDbConfig> = {
  version: '8.0',
  autoStart: true,
};

const exampleLocal: ExampleConfig = {
  title: 'Local MongoDB on another port',
  description: 'Install MongoDB 8.0 with mongosh and run it in the background on port 27018, so it doesn\'t clash with a MongoDB that runs in Docker on 27017.',
  configs: [{
    type: 'mongodb',
    version: '8.0',
    port: 27_018,
    autoStart: true,
  }],
};

const exampleNode: ExampleConfig = {
  title: 'Node.js and MongoDB for a MERN app',
  description: 'Install the Node.js LTS with nvm next to a local MongoDB server, the usual setup for an Express or Next.js app that talks to MongoDB.',
  configs: [
    { type: 'nvm', nodeVersions: ['lts'], global: 'lts' },
    { type: 'mongodb', version: '8.0' },
  ],
};

interface MongoDbInstallation {
  configFile: string;
  /** The brew formula (mongodb-community@8.0) on macOS */
  formula?: string;
  service: ServiceRef;
  version?: string;
}

export class MongoDbResource extends Resource<MongoDbConfig> {
  getSettings(): ResourceSettings<MongoDbConfig> {
    return {
      id: 'mongodb',
      operatingSystems: [OS.Darwin, OS.Linux],
      requires: { macOS: ['homebrew'] },
      schema,
      parameterSettings: {
        version: { primary: true },
        port: { type: 'number', canModify: true },
        autoStart: { type: 'boolean', canModify: true, default: true },
      },
      registry: {
        category: ResourceCategory.DATABASES,
        keywords: ['mongo', 'mongod', 'mongosh', 'nosql', 'document-database', 'mern', 'mongodump'],
        homepage: 'https://www.mongodb.com/try/download/community',
        alternatives: ['postgres', 'mysql'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleLocal,
          example2: exampleNode,
        },
      },
    };
  }

  async refresh(): Promise<Partial<MongoDbConfig> | null> {
    const installation = await this.findInstallation();
    if (!installation) {
      return null;
    }

    const config = await this.readConfig(installation);
    return {
      autoStart: await isAutoStartEnabled(installation.service),
      port: readConfigPort(config) ?? DEFAULT_MONGODB_PORT,
      version: installation.version as MongoDbConfig['version'],
    };
  }

  async create(plan: CreatePlan<MongoDbConfig>): Promise<void> {
    const { autoStart = true, port, version = DEFAULT_MONGODB_VERSION } = plan.desiredConfig;

    await this.install(version);
    const installation = await this.findInstallation();
    if (!installation) {
      throw new Error('MongoDB was installed but Codify can\'t find it.');
    }

    if (port !== undefined) {
      await this.writePort(installation, port);
    }

    if (autoStart) {
      await this.start(installation, port ?? DEFAULT_MONGODB_PORT);
    }
  }

  async modify(pc: ParameterChange<MongoDbConfig>, plan: ModifyPlan<MongoDbConfig>): Promise<void> {
    const installation = await this.findInstallation();
    if (!installation) {
      throw new Error('MongoDB isn\'t installed.');
    }

    const port = plan.desiredConfig.port ?? DEFAULT_MONGODB_PORT;
    switch (pc.name) {
      case 'port': {
        await this.writePort(installation, port);
        if (await isServiceRunning(installation.service)) {
          await restartService(installation.service);
          await this.waitForServer(port);
        }

        break;
      }

      case 'autoStart': {
        await (pc.newValue ? this.start(installation, port) : setAutoStart(installation.service, false));
        break;
      }
    }
  }

  async destroy(_plan: DestroyPlan<MongoDbConfig>): Promise<void> {
    const installation = await this.findInstallation();
    if (!installation) {
      return;
    }

    await setAutoStart(installation.service, false);

    if (Utils.isMacOS()) {
      await Utils.uninstallViaPkgMgr(`mongodb/brew/${installation.formula}`, undefined, PackageManager.BREW);
      await this.removeUnusedBrewDependencies();
      const prefix = await this.brewPrefix();
      Utils.log(`Kept your databases in ${prefix}/var/mongodb, the logs in ${prefix}/var/log/mongodb and ${installation.configFile}. Delete them to remove everything.`);
      return;
    }

    await Utils.uninstallViaPkgMgr(LINUX_PACKAGE);
    await removeRootFiles(await this.ownRepositoryFiles());
    Utils.log('Kept your databases in /var/lib/mongodb and the logs in /var/log/mongodb. Delete them to remove everything.');
  }

  private async install(version: string): Promise<void> {
    if (Utils.isMacOS()) {
      // The formula comes from MongoDB's tap. Homebrew 5 only installs from taps you trust, so Codify trusts it (older
      // versions have no trust command). It brings mongosh and the database tools along.
      const env = { HOMEBREW_NO_AUTO_UPDATE: 1, HOMEBREW_NO_ASK: 1, NONINTERACTIVE: 1 };
      await getPty().spawn(`brew tap ${BREW_TAP}`, { env, interactive: true });
      await getPty().spawnSafe(`brew trust ${BREW_TAP}`, { env, interactive: true });
      await Utils.installViaPkgMgr(brewTapFormula(version), undefined, PackageManager.BREW);
      return;
    }

    const osRelease = parseOsRelease(await fs.readFile('/etc/os-release', 'utf8').catch(() => ''));
    if (Utils.isDebianBased()) {
      await this.addAptRepository(osRelease, version);
    } else if (Utils.isRedhatBased()) {
      await this.addRpmRepository(osRelease, version);
    } else {
      throw new Error('MongoDB publishes packages for Debian, Ubuntu and Red Hat based systems only. On Arch, install mongodb-bin with the aur resource (https://codifycli.com/resources/aur), or run MongoDB in Docker with the docker-container resource.');
    }

    // apt-get update runs first, so the new repository's packages are found
    await Utils.installViaPkgMgr(LINUX_PACKAGE);
  }

  private async addAptRepository(osRelease: Record<string, string>, version: string): Promise<void> {
    const ours = (await fs.readFile(APT_SOURCES_PATH, 'utf8').catch(() => '')).startsWith(CODIFY_MARKER);
    if (!ours && await aptSourceExists('repo.mongodb.org')) {
      Utils.log('Using the MongoDB apt repository that is already set up in /etc/apt/sources.list.d.');
      return;
    }

    const repositories = aptRepositories(osRelease, version);
    const architecture = await debArchitecture();
    let repository = repositories[0];
    for (const candidate of repositories) {
      // eslint-disable-next-line no-await-in-loop
      if (await aptSuiteHasServer(aptPackagesUrl(candidate, version, architecture))) {
        repository = candidate;
        break;
      }
    }

    if (!repository) {
      throw new Error(`MongoDB ${version} has no packages for this release. See https://www.mongodb.com/docs/manual/administration/install-on-linux/ for the supported ones.`);
    }

    if (repository !== repositories[0]) {
      Utils.log(`MongoDB doesn't build ${version} for ${repositories[0].suite} yet: using the packages for ${repository.suite}.`);
    }

    Utils.log(`Adding MongoDB's apt repository (${APT_SOURCES_PATH}) and its signing key (${aptKeyPath(version)}).`);
    await downloadFile(keyUrl(version), aptKeyPath(version), { requiresRoot: true });
    await writeRootFile(APT_SOURCES_PATH, aptSources(repository, version, architecture));
  }

  private async addRpmRepository(osRelease: Record<string, string>, version: string): Promise<void> {
    const ours = (await fs.readFile(RPM_REPO_PATH, 'utf8').catch(() => '')).startsWith(CODIFY_MARKER);
    const { status } = await getPty().spawnSafe('grep -rqsF repo.mongodb.org /etc/yum.repos.d');
    if (!ours && status === SpawnStatus.SUCCESS) {
      Utils.log('Using the MongoDB repository that is already set up in /etc/yum.repos.d.');
      return;
    }

    const architecture = (await Utils.isArmArch()) ? 'aarch64' : 'x86_64';
    const releases = rpmReleases(osRelease);
    let release = releases.at(-1)!;
    for (const candidate of releases) {
      // eslint-disable-next-line no-await-in-loop
      if (await urlExists(rpmRepodataUrl(candidate, version, architecture))) {
        release = candidate;
        break;
      }
    }

    Utils.log(`Adding MongoDB's repository (${RPM_REPO_PATH}).`);
    await writeRootFile(RPM_REPO_PATH, rpmRepoFile(release, version));
  }

  /** The repository files and keys Codify wrote. Files the user wrote (they have no marker) stay. */
  private async ownRepositoryFiles(): Promise<string[]> {
    const files: string[] = [];
    for (const file of [APT_SOURCES_PATH, RPM_REPO_PATH]) {
      // eslint-disable-next-line no-await-in-loop
      if ((await fs.readFile(file, 'utf8').catch(() => '')).startsWith(CODIFY_MARKER)) {
        files.push(file);
      }
    }

    if (files.includes(APT_SOURCES_PATH)) {
      files.push(...MONGODB_VERSIONS.map((version) => aptKeyPath(version)));
    }

    return files;
  }

  private async findInstallation(): Promise<MongoDbInstallation | null> {
    const $ = getPty();

    if (Utils.isMacOS()) {
      const { data, status } = await $.spawnSafe('brew list --formula -1', { env: { HOMEBREW_NO_AUTO_UPDATE: 1 }, interactive: true });
      const formula = status === SpawnStatus.SUCCESS ? findBrewFormula(data) : undefined;
      if (!formula) {
        return null;
      }

      let version = releaseSeries(formula);
      if (!version) {
        const mongod = await $.spawnSafe('mongod --version', { interactive: true });
        version = releaseSeries(mongod.data);
      }

      return {
        configFile: path.join(await this.brewPrefix(), 'etc', 'mongod.conf'),
        formula,
        service: { brew: formula },
        version,
      };
    }

    let installed: string | undefined;
    if (Utils.isDebianBased()) {
      const { data } = await $.spawnSafe(`dpkg-query -W -f='\${db:Status-Abbrev} \${Version}' ${LINUX_SERVER_PACKAGE}`);
      installed = data.trim().startsWith('ii') ? data.trim() : undefined;
    } else if (Utils.isRedhatBased()) {
      const { data, status } = await $.spawnSafe(`rpm -q --qf '%{VERSION}' ${LINUX_SERVER_PACKAGE}`);
      installed = status === SpawnStatus.SUCCESS ? data.trim() : undefined;
    }

    if (!installed) {
      return null;
    }

    return {
      configFile: LINUX_CONFIG_PATH,
      service: { systemd: LINUX_SERVICE },
      version: releaseSeries(installed),
    };
  }

  private async readConfig(installation: MongoDbInstallation): Promise<string> {
    return fs.readFile(installation.configFile, 'utf8').catch(() => '');
  }

  private async writePort(installation: MongoDbInstallation, port: number): Promise<void> {
    const current = await this.readConfig(installation);
    if (readConfigPort(current) === port) {
      return;
    }

    Utils.log(`Setting port ${port} in ${installation.configFile}.`);
    const updated = setConfigPort(current, port);
    if (Utils.isMacOS()) {
      await fs.writeFile(installation.configFile, updated, 'utf8');
    } else {
      await writeRootFile(installation.configFile, updated);
    }
  }

  private async start(installation: MongoDbInstallation, port: number): Promise<void> {
    if (Utils.isLinux()) {
      // MongoDB's docs: the unit isn't always known to systemd right after the install
      await getPty().spawnSafe('systemctl daemon-reload', { requiresRoot: true });
    }

    await setAutoStart(installation.service, true);
    await this.waitForServer(port);
  }

  private async waitForServer(port: number): Promise<void> {
    const $ = getPty();
    await waitFor(async () => {
      const { data, status } = await $.spawnSafe(`mongosh --port ${port} --quiet --norc --eval ${shellArg('db.runCommand({ ping: 1 }).ok')}`, { interactive: true });
      return status === SpawnStatus.SUCCESS && /^1$/m.test(data.trim());
    }, `MongoDB on port ${port}`, 60);
  }

  /** mongosh and the database tools came with the formula: remove them when nothing else uses them */
  private async removeUnusedBrewDependencies(): Promise<void> {
    const $ = getPty();
    const env = { HOMEBREW_NO_AUTO_UPDATE: 1 };
    const { data: onRequest } = await $.spawnSafe('brew list --formula --installed-on-request -1', { env, interactive: true });
    const requested = new Set(onRequest.split(/\r?\n/).map((line) => line.trim()));

    for (const dependency of BREW_DEPENDENCIES) {
      if (requested.has(dependency)) {
        continue;
      }

      // eslint-disable-next-line no-await-in-loop
      const { data, status } = await $.spawnSafe(`brew uses --installed ${dependency}`, { env, interactive: true });
      if (status === SpawnStatus.SUCCESS && data.trim() === '') {
        // eslint-disable-next-line no-await-in-loop
        await Utils.uninstallViaPkgMgr(dependency, undefined, PackageManager.BREW);
      }
    }
  }

  private async brewPrefix(): Promise<string> {
    const { data } = await getPty().spawn('brew --prefix', { interactive: true });
    return data.trim().split(/\r?\n/).at(-1)!.trim();
  }
}

/** Whether a suite's package index has the server. Offline or blocked: assume it does, apt will say. */
async function aptSuiteHasServer(url: string): Promise<boolean> {
  try {
    const response = await fetch(url);
    return response.ok && indexHasPackage(await response.text(), LINUX_PACKAGE);
  } catch {
    return true;
  }
}

/** Whether MongoDB's repository has a release (HEAD request). Offline or blocked: assume it does, dnf will say. */
async function urlExists(url: string): Promise<boolean> {
  try {
    const response = await fetch(url, { method: 'HEAD' });
    return response.ok;
  } catch {
    return true;
  }
}
