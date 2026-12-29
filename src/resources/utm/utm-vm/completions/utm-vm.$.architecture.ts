import { byPopularity } from '../../../../utils/completions.js';

// QEMU's names for the systems people emulate
export default byPopularity([
  'aarch64', 'x86_64', 'i386', 'arm', 'riscv64', 'ppc', 'ppc64', 'm68k', 'mips', 'sparc', 's390x',
]);
