import { getPty, SpawnStatus, Utils } from '@codifycli/plugin-core';
import fs from 'node:fs/promises';
import path from 'node:path';

import { MISE_ENV, quote } from '../mise-cli.js';

/**
 * macOS apps find Java through /usr/libexec/java_home (IDEs, Gradle outside a shell where mise is active), which only
 * looks in this folder. mise installs JDKs in its own folder, so they are linked here, as mise's docs suggest:
 * https://mise.jdx.dev/lang/java.html
 */
export const JVM_DIR = '/Library/Java/JavaVirtualMachines';

export function isJavaTool(tool: string | undefined): boolean {
  return tool === 'java' || tool === 'core:java';
}

/** The folder a version's link gets in {@link JVM_DIR} (ex: mise-temurin-21.jdk) */
export function jdkLinkName(version: string): string {
  return `mise-${version.replaceAll(/[^\w.-]/g, '-')}.jdk`;
}

/** Links the JDK mise installed for `version` (ex: temurin-21) into {@link JVM_DIR}. macOS only; asks for sudo. */
export async function linkJdk(version: string): Promise<void> {
  if (!Utils.isMacOS()) {
    return;
  }

  const $ = getPty();
  const { data, status } = await $.spawnSafe(`mise where ${quote(`java@${version}`)}`, { env: MISE_ENV, interactive: true });
  const home = data.trim().split(/\r?\n/).at(-1)?.trim();
  if (status !== SpawnStatus.SUCCESS || !home) {
    Utils.log(`Couldn't find where mise installed Java ${version}, so it isn't linked into ${JVM_DIR}. /usr/libexec/java_home won't list it.`);
    return;
  }

  // macOS builds are bundles (Contents/Home). Builds without one can't be registered with java_home
  const contents = path.join(home, 'Contents');
  if (!(await fs.stat(contents).catch(() => null))?.isDirectory()) {
    return;
  }

  const link = path.join(JVM_DIR, jdkLinkName(version));
  await $.spawn(`mkdir -p ${quote(link)} && ln -sfn ${quote(contents)} ${quote(path.join(link, 'Contents'))}`, { requiresRoot: true });
  Utils.log(`Linked Java ${version} from mise into ${link}, so /usr/libexec/java_home and IDEs find it.`);
}

/** Removes what {@link linkJdk} added. macOS only. */
export async function unlinkJdk(version: string): Promise<void> {
  if (!Utils.isMacOS()) {
    return;
  }

  const link = path.join(JVM_DIR, jdkLinkName(version));
  if (!(await fs.lstat(link).catch(() => null))) {
    return;
  }

  await getPty().spawn(`rm -rf ${quote(link)}`, { requiresRoot: true });
}
