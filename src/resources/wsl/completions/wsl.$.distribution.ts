import { distributionNames } from '../wsl-utils.js';

// The list `wsl --list --online` reads. The defaults of each family come first
const DISTRIBUTION_INFO_URL = 'https://raw.githubusercontent.com/microsoft/WSL/master/distributions/DistributionInfo.json';

export default async function loadWslDistributions(): Promise<string[]> {
  const response = await fetch(DISTRIBUTION_INFO_URL);
  if (!response.ok) {
    throw new Error(`Unable to fetch the WSL distribution list: ${response.status} ${response.statusText}`);
  }

  return distributionNames(await response.json());
}
