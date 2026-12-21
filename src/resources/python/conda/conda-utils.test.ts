import { describe, expect, it } from 'vitest';

import {
  describeEnvironment,
  isEnvironmentEqual,
  isPackageInstalled,
  miniforgeUrl,
  missingPackages,
  parsePackageRecord,
  parsePackageSpec,
  parseRequestedPackages,
  satisfiesConstraint,
} from './conda-utils.js';

describe('conda utils', () => {
  it('picks the installer for the system', () => {
    expect(miniforgeUrl('Linux', false)).toMatch(/Miniforge3-Linux-x86_64\.sh$/);
    expect(miniforgeUrl('Linux', true)).toMatch(/Miniforge3-Linux-aarch64\.sh$/);
    expect(miniforgeUrl('MacOSX', true)).toMatch(/Miniforge3-MacOSX-arm64\.sh$/);
  });

  it('parses conda-meta records', () => {
    expect(parsePackageRecord('python-3.13.2-hf636f53_101_cp313.json')).toEqual({ name: 'python', version: '3.13.2' });
    expect(parsePackageRecord('scikit-learn-1.6.1-py313h8ef605b_0.json')).toEqual({ name: 'scikit-learn', version: '1.6.1' });
    expect(parsePackageRecord('history')).toBeUndefined();
  });

  it('parses the packages someone asked for', () => {
    const history = [
      '==> 2026-12-01 10:00:00 <==',
      '# cmd: /home/ada/miniforge3/bin/conda create -n ml python=3.13 numpy',
      '# conda version: 26.10.0',
      '+conda-forge/linux-64::python-3.13.2-hf636f53_101_cp313',
      "# update specs: ['python=3.13', 'numpy']",
      '==> 2026-12-02 10:00:00 <==',
      `# update specs: ["pandas[version='>=2']", 'scipy']`,
      '==> 2026-12-03 10:00:00 <==',
      "# remove specs: ['numpy']",
    ].join('\n');
    expect(parseRequestedPackages(history).slice(0, 1)).toEqual(['python=3.13']);
    expect(parseRequestedPackages(history)).toContain('scipy');
    expect(parseRequestedPackages(history)).not.toContain('numpy');
  });

  it('parses package specs', () => {
    expect(parsePackageSpec('numpy')).toEqual({ name: 'numpy', constraint: '' });
    expect(parsePackageSpec('conda-forge::PyTorch=2.5')).toEqual({ name: 'pytorch', constraint: '=2.5' });
    expect(parsePackageSpec('python 3.13.*')).toEqual({ name: 'python', constraint: '3.13.*' });
    expect(parsePackageSpec("pandas[version='>=2,<3']")).toEqual({ name: 'pandas', constraint: '>=2,<3' });
  });

  it('matches versions like conda does', () => {
    expect(satisfiesConstraint('=3.1', '3.13.2')).toBe(false);
    expect(satisfiesConstraint('=3.13', '3.13.2')).toBe(true);
    expect(satisfiesConstraint('=3.13.*', '3.13.2')).toBe(true);
    expect(satisfiesConstraint('==3.13', '3.13.2')).toBe(false);
    expect(satisfiesConstraint('3.13.2', '3.13.2')).toBe(true);
    expect(satisfiesConstraint('>=1.24,<2', '1.26.4')).toBe(true);
    expect(satisfiesConstraint('>=1.24,<2', '2.0.0')).toBe(false);
    expect(satisfiesConstraint('=1.8|=1.9', '1.9.3')).toBe(true);
    expect(satisfiesConstraint('!=1.9.*', '1.9.3')).toBe(false);
    expect(satisfiesConstraint('~=1.4.2', '1.4.9')).toBe(true);
    expect(satisfiesConstraint('~=1.4.2', '1.5.0')).toBe(false);
    expect(satisfiesConstraint('=2.5=cuda*', '2.5.1')).toBe(true);
  });

  it('compares environments by their declared packages', () => {
    const installed = [{ name: 'python', version: '3.13.2' }, { name: 'numpy', version: '1.26.4' }];
    expect(isPackageInstalled('Python=3.13', installed)).toBe(true);

    const same = { name: 'ml', packages: ['python=3.13'], channels: ['bioconda'] };
    expect(describeEnvironment('ml', installed, same)).toEqual(same);
    expect(isEnvironmentEqual(same, describeEnvironment('ml', installed, same))).toBe(true);

    const newer = { name: 'ml', packages: ['python=3.13', 'numpy>=2'] };
    const current = describeEnvironment('ml', installed, newer);
    expect(isEnvironmentEqual(newer, current)).toBe(false);
    expect(missingPackages(newer, current)).toEqual(['numpy>=2']);
    expect(missingPackages(newer, undefined)).toEqual(['python=3.13', 'numpy>=2']);
    expect(isEnvironmentEqual({ name: 'empty' }, { name: 'empty', packages: ['python'] })).toBe(true);
  });
});
