import { byPopularity, RankedCompletions } from './completions.js';
import { fetchJson, fetchText } from './fetch-list.js';

type Architecture = 'amd64' | 'arm64';

interface Release {
  codename?: string;
  cycle: string;
  eol: boolean | string;
  lts: boolean | string;
}

/** Installer ISOs of the Linux distributions people put in a VM. */
export async function loadAmd64Isos(): Promise<RankedCompletions> {
  return byPopularity(await isos('amd64'));
}

export async function loadArm64Isos(): Promise<RankedCompletions> {
  return byPopularity(await isos('arm64'));
}

/** Images that boot without an installer and are set up by cloud-init. The addresses always have the newest build. */
export async function loadCloudImages(): Promise<RankedCompletions> {
  const [ubuntu, debian] = await Promise.all([
    supported('ubuntu', 4),
    supported('debian', 3),
  ]);

  return byPopularity([
    ...ubuntu.map((r) => {
      const name = r.codename!.split(' ')[0].toLowerCase();
      return `https://cloud-images.ubuntu.com/${name}/current/${name}-server-cloudimg-amd64.img`;
    }),
    ...debian.map((r) => {
      const name = r.codename!.toLowerCase();
      return `https://cloud.debian.org/images/cloud/${name}/latest/debian-${r.cycle}-genericcloud-amd64.qcow2`;
    }),
    'https://geo.mirror.pkgbuild.com/images/latest/Arch-Linux-x86_64-cloudimg.qcow2',
    'https://cloud.centos.org/centos/10-stream/x86_64/images/CentOS-Stream-GenericCloud-10-latest.x86_64.qcow2',
    'https://dl.rockylinux.org/pub/rocky/9/images/x86_64/Rocky-9-GenericCloud.latest.x86_64.qcow2',
    'https://repo.almalinux.org/almalinux/9/cloud/x86_64/images/AlmaLinux-9-GenericCloud-latest.x86_64.qcow2',
  ]);
}

async function isos(architecture: Architecture): Promise<string[]> {
  const ubuntu = (await supported('ubuntu', 4)).filter((r) => r.lts);
  const folders = [
    // Ubuntu keeps its arm64 ISOs on another server
    ...ubuntu.map((r) => architecture === 'amd64'
      ? `https://releases.ubuntu.com/${r.cycle}/`
      : `https://cdimage.ubuntu.com/releases/${r.cycle}/release/`),
    `https://cdimage.debian.org/debian-cd/current/${architecture}/iso-cd/`,
    ...(architecture === 'amd64' ? ['https://geo.mirror.pkgbuild.com/iso/latest/'] : []),
  ];

  const lists = await Promise.all(folders.map(async (folder) => isoAddresses(folder, await fetchText(folder), architecture)));
  return lists.flat();
}

/** The ISOs linked from a download folder, for one architecture. */
export function isoAddresses(folder: string, html: string, architecture: Architecture): string[] {
  const files = [...html.matchAll(/href="([^"/?]+\.iso)"/g)].map((match) => match[1]);
  const other = architecture === 'amd64' ? 'arm64' : 'amd64';
  return [...new Set(files)]
    // Only the newest point release: older ones stay in the folder. Debian also has a Mac build and an edu one
    .filter((file) => !file.includes(other) && !/-(mac|edu)-|debian-(mac|edu)/.test(file))
    .sort((a, b) => b.localeCompare(a, 'en', { numeric: true }))
    .filter((file, idx, all) => all.findIndex((f) => withoutVersion(f) === withoutVersion(file)) === idx)
    .map((file) => folder + file);
}

function withoutVersion(file: string): string {
  return file.replaceAll(/\d+(\.\d+)*/g, '#');
}

async function supported(product: string, limit: number): Promise<Release[]> {
  const today = new Date().toISOString().slice(0, 10);
  const releases = await fetchJson<Release[]>(`https://endoflife.date/api/${product}.json`);
  return releases
    .filter((r) => r.codename && (typeof r.eol === 'string' ? r.eol > today : !r.eol))
    .slice(0, limit);
}
