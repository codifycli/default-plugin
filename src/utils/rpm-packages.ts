import zlib from 'node:zlib';

import { byPopularity, RankedCompletions, sortByRanking } from './completions.js';
import { fetchBytes, fetchText } from './fetch-list.js';

/** What people install first on a development machine, by its name on Fedora and Enterprise Linux. */
const COMMON_PACKAGES = [
  'git', 'curl', 'wget', 'vim-enhanced', 'neovim', 'tmux', 'htop', 'jq', 'gcc', 'gcc-c++', 'make', 'cmake', 'python3',
  'python3-pip', 'nodejs', 'golang', 'rust', 'cargo', 'java-21-openjdk-devel', 'podman', 'zsh', 'fish', 'ripgrep',
  'fd-find', 'bat', 'fzf', 'unzip', 'zip', 'tar', 'openssl', 'openssl-devel', 'nginx', 'httpd', 'postgresql-server',
  'mariadb-server', 'redis', 'valkey', 'sqlite', 'ansible-core', 'gh', 'ShellCheck', 'ffmpeg-free', 'ImageMagick',
  'gdb', 'strace', 'lsof', 'bind-utils', 'nmap', 'rsync', 'tree', 'btop', 'direnv', 'zoxide', 'openssh-server',
  'util-linux-user', 'dnf-plugins-core',
];

/**
 * Packages almost nobody types: libraries packaged for building other packages, translations, debug and font parts.
 * They are more than half of Fedora's list.
 */
const NOISE = /^(rust|golang|ghc|perl|texlive|nodejs|R|ocaml|erlang|php-(?!cli$|fpm$|devel$)[a-z]+)-.+|-(debuginfo|debugsource|javadoc|langpack-.+|l10n-.+|langpacks?|tests?|doc|docs|help|static|headless-slowdebug|fastdebug|slowdebug)$|^(glibc-langpack|libreoffice-langpack|hunspell|mingw(32|64)|python3-.+\+|kernel-)/;
const KEEP = new Set(['golang-bin', 'perl-App-cpanminus', 'rust-analyzer', 'rust-src', 'nodejs-npm', 'kernel-devel', 'kernel-headers']);

/** The packages of rpm repositories (addresses of the folders that hold repodata/), the common ones first. */
export async function loadRpmPackages(repositories: string[]): Promise<RankedCompletions> {
  const lists = await Promise.all(repositories.map((repository) => repositoryPackages(repository)));
  const names = [...new Set(lists.flat())].filter((name) => KEEP.has(name) || !NOISE.test(name)).sort();
  const available = new Set(names);
  return byPopularity(sortByRanking(names, COMMON_PACKAGES.filter((name) => available.has(name))));
}

async function repositoryPackages(repository: string): Promise<string[]> {
  const index = await fetchText(`${repository}/repodata/repomd.xml`);
  const location = index.match(/<data type="primary">[\S\s]*?<location href="([^"]+)"/)?.[1];
  if (!location) {
    throw new Error(`${repository} has no primary package list`);
  }

  return packageNames(decompress(location, await fetchBytes(`${repository}/${location}`)));
}

function decompress(name: string, data: Buffer): Buffer {
  // In Node since 22.15, but not in @types/node 22 yet
  return name.endsWith('.zst')
    ? (zlib as unknown as { zstdDecompressSync(data: Buffer): Buffer }).zstdDecompressSync(data)
    : zlib.gunzipSync(data);
}

export function packageNames(primaryXml: Buffer | string): string[] {
  return [...new Set([...primaryXml.toString('utf8').matchAll(/^\s*<name>([^<]+)<\/name>/gm)].map((match) => match[1]))];
}
