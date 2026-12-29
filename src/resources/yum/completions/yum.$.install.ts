import { RankedCompletions } from '../../../utils/completions.js';
import { loadRpmPackages } from '../../../utils/rpm-packages.js';

const MIRROR = 'https://mirror.stream.centos.org/9-stream';

/** The packages of Enterprise Linux 9 (CentOS Stream): the distributions that still come with yum follow it. */
export default async function loadYumPackages(): Promise<RankedCompletions> {
  return loadRpmPackages([`${MIRROR}/BaseOS/x86_64/os`, `${MIRROR}/AppStream/x86_64/os`]);
}
