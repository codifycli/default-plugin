import { byPopularity, RankedCompletions } from '../../../utils/completions.js';

const PAGE_SIZE = 24; // the largest page searchPlugins accepts
const MAX_PLUGINS = 500;

/**
 * The most downloaded JetBrains Marketplace plugins that support an IDE, most downloaded first.
 *
 * `product` is the Marketplace product code, not the resource id: idea, clion, go, phpstorm, pycharm, rider, ruby,
 * rust, webstorm.
 */
export async function loadJetbrainsPlugins(product: string): Promise<RankedCompletions> {
  const ids: string[] = [];

  for (let offset = 0; offset < MAX_PLUGINS; offset += PAGE_SIZE) {
    const response = await fetch(
      `https://plugins.jetbrains.com/api/searchPlugins?products=${product}&orderBy=downloads&max=${PAGE_SIZE}&offset=${offset}`,
      { headers: { Accept: 'application/json' } },
    );

    if (!response.ok) {
      throw new Error(`JetBrains Marketplace error for ${product}: ${response.status} ${await response.text()}`);
    }

    const { plugins } = await response.json() as { plugins?: Array<{ xmlId?: string }> };
    if (!plugins?.length) {
      break;
    }

    ids.push(...plugins.map((p) => p.xmlId).filter((id): id is string => typeof id === 'string' && id.length > 0));
  }

  return byPopularity(ids);
}
