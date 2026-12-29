import { gunzipSync } from 'node:zlib';

import { byPopularity, RankedCompletions, sortByRanking } from '../../../utils/completions.js';
import { fetchBytes } from '../../../utils/fetch-list.js';

const COMMON_PACKAGES = [
  'git', 'curl', 'wget', 'build-essential', 'vim', 'neovim', 'tmux', 'htop', 'jq', 'python3', 'python3-pip',
  'python3-venv', 'nodejs', 'npm', 'golang-go', 'cmake', 'gcc', 'g++', 'make', 'zsh', 'fish', 'ripgrep', 'fd-find', 'bat',
  'fzf', 'unzip', 'zip', 'ca-certificates', 'gnupg', 'openssh-server', 'docker.io', 'nginx', 'apache2', 'postgresql',
  'mariadb-server', 'redis-server', 'sqlite3', 'ffmpeg', 'imagemagick', 'libssl-dev', 'pkg-config', 'shellcheck', 'tree',
  'btop', 'ncdu', 'net-tools', 'dnsutils', 'nmap', 'rsync', 'gh', 'direnv', 'zoxide', 'default-jdk', 'php-cli', 'ruby-full',
];

/**
 * The packages of Debian stable: the common ones, then most installed first (popcon, the machines that report it).
 * The names are the ones apt installs, not the source packages they are built from.
 */
export default async function loadAptPackages(): Promise<RankedCompletions> {
  const [index, popcon] = await Promise.all([
    fetchBytes('https://deb.debian.org/debian/dists/stable/main/binary-amd64/Packages.gz'),
    // Only the order comes from popcon, so the list doesn't fail with it
    fetchBytes('https://popcon.debian.org/by_inst.gz').then((data) => popconRanking(text(data))).catch(() => [] as string[]),
  ]);

  const names = [...text(index).matchAll(/^Package: (\S+)$/gm)].map((match) => match[1]).sort();
  const available = new Set(names);
  return byPopularity(sortByRanking(names, [...COMMON_PACKAGES.filter((name) => available.has(name)), ...popcon]));
}

/** "1     apt    297290 267628 ..." lines, already in order. */
function popconRanking(list: string): string[] {
  return [...list.matchAll(/^\d+\s+(\S+)\s+\d/gm)].map((match) => match[1]);
}

function text(data: Buffer): string {
  // fetch may already have decompressed it
  return (data[0] === 0x1F && data[1] === 0x8B ? gunzipSync(data) : data).toString('latin1');
}
