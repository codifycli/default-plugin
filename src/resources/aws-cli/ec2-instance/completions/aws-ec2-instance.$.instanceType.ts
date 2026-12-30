import { byPopularity, RankedCompletions, sortByRanking } from '../../../../utils/completions.js';
import { fetchJson } from '../../../../utils/fetch-list.js';

const COMMON_TYPES = [
  't3.micro', 't3.small', 't3.medium', 't3.large', 't4g.micro', 't4g.small', 't4g.medium', 't4g.large', 't3.xlarge',
  'm7i.large', 'm7g.large', 'c7i.large', 'c7g.large', 'r7i.large', 'm7i.xlarge', 'c7i.xlarge', 'g5.xlarge', 'g6.xlarge',
];

/** Every instance type of the EC2 API (its definition in the AWS CLI). */
export default async function loadInstanceTypes(): Promise<RankedCompletions> {
  const api = await fetchJson<{ shapes: { InstanceType: { enum: string[] } } }>(
    'https://raw.githubusercontent.com/boto/botocore/develop/botocore/data/ec2/2016-11-15/service-2.json',
  );
  return byPopularity(sortByRanking(api.shapes.InstanceType.enum, COMMON_TYPES));
}
