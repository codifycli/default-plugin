import { RankedCompletions, byPopularity } from '../../../utils/completions.js';

/**
 * Packages people install globally are command line tools, which Packagist's popularity list (mostly libraries) ranks
 * low. These come first, then the most downloaded packages that ship a command (Packagist's "bin" field isn't in the
 * list API, so the rest are the popular packages as they are).
 */
const GLOBAL_TOOLS = [
  'laravel/installer',
  'phpstan/phpstan',
  'friendsofphp/php-cs-fixer',
  'squizlabs/php_codesniffer',
  'phpunit/phpunit',
  'laravel/pint',
  'vimeo/psalm',
  'rector/rector',
  'psy/psysh',
  'wp-cli/wp-cli-bundle',
  'drush/drush',
  'symfony/var-dumper',
  'phpmd/phpmd',
  'phpdocumentor/phpdocumentor',
  'deployer/deployer',
  'humbug/box',
  'laravel/valet',
  'cpriego/valet-linux',
  'phan/phan',
  'infection/infection',
];

interface PopularPage {
  next?: string;
  packages: Array<{ name: string }>;
}

export default async function loadComposerPackages(): Promise<RankedCompletions> {
  const names: string[] = [...GLOBAL_TOOLS];
  let url: string | undefined = 'https://packagist.org/explore/popular.json?per_page=100';

  for (let page = 0; url && page < 10; page++) {
    // eslint-disable-next-line no-await-in-loop
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Packagist answered ${response.status} for ${url}`);
    }

    // eslint-disable-next-line no-await-in-loop
    const data = await response.json() as PopularPage;
    names.push(...data.packages.map((p) => p.name));
    url = data.next;
  }

  return byPopularity([...new Set(names)]);
}
