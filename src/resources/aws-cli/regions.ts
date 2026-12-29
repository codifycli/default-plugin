import { byPopularity, RankedCompletions, sortByRanking } from '../../utils/completions.js';
import { fetchJson } from '../../utils/fetch-list.js';

const COMMON_REGIONS = [
  'us-east-1', 'us-west-2', 'us-east-2', 'eu-west-1', 'eu-central-1', 'ap-southeast-1', 'ap-northeast-1',
  'ap-southeast-2', 'ap-south-1', 'eu-west-2', 'us-west-1', 'ca-central-1', 'sa-east-1',
];

/** Every AWS region (from the AWS CLI's own endpoint list), the most used first. */
export async function loadAwsRegions(): Promise<RankedCompletions> {
  const { partitions } = await fetchJson<{ partitions: Array<{ partition: string; regions: Record<string, unknown> }> }>(
    'https://raw.githubusercontent.com/boto/botocore/develop/botocore/data/endpoints.json',
  );
  const regions = partitions
    .filter(({ partition }) => ['aws', 'aws-cn', 'aws-us-gov'].includes(partition))
    .flatMap((partition) => Object.keys(partition.regions).sort());
  return byPopularity(sortByRanking(regions, COMMON_REGIONS));
}
