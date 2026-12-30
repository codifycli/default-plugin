import { RankedCompletions, byPopularity } from '../../../utils/completions.js';
import { parseChocoFeedIds, parseChocoFeedNext } from '../chocolatey-utils.js';

// The community repository's OData feed: the latest version of each package, most downloaded first. Each page holds
// about 40 packages and links to the next one
const FIRST_PAGE = 'https://community.chocolatey.org/api/v2/Packages()?$filter=IsLatestVersion&$orderby=DownloadCount%20desc&$select=Id&$top=100';
const MAX_PAGES = 50;

export default async function loadChocolateyPackages(): Promise<RankedCompletions> {
  const ids: string[] = [];
  let url: string | undefined = FIRST_PAGE;

  for (let page = 0; url && page < MAX_PAGES; page++) {
    const response = await fetch(url, { headers: { Accept: 'application/atom+xml' } });
    if (!response.ok) {
      throw new Error(`Unable to fetch the Chocolatey packages: ${response.status} ${response.statusText}`);
    }

    const xml = await response.text();
    for (const id of parseChocoFeedIds(xml)) {
      if (!ids.includes(id)) ids.push(id);
    }

    url = parseChocoFeedNext(xml);
  }

  return byPopularity(ids);
}
