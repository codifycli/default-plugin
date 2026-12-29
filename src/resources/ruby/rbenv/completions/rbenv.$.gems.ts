import { byPopularity, RankedCompletions } from '../../../../utils/completions.js';
import { fetchText } from '../../../../utils/fetch-list.js';

// Gems people install by hand are command line tools. The most downloaded gems are mostly libraries of other gems
const COMMON_GEMS = [
  'bundler', 'rails', 'cocoapods', 'fastlane', 'jekyll', 'rubocop', 'solargraph', 'ruby-lsp', 'rake', 'rspec', 'pry',
  'irb', 'sinatra', 'puma', 'foreman', 'kamal', 'debug', 'rubocop-rails', 'standard', 'reek', 'brakeman', 'sorbet',
  'tapioca', 'steep', 'rbs', 'yard', 'thor', 'colorls', 'tmuxinator', 'mailcatcher', 'compass', 'sass', 'htmlbeautifier',
  'erb_lint', 'overcommit', 'licensed', 'aws-sdk', 'xcodeproj', 'xcpretty', 'slather', 'danger', 'jazzy',
];
const PAGES = 10;

export default async function loadGems(): Promise<RankedCompletions> {
  const gems: string[] = [];
  for (let page = 1; page <= PAGES; page++) {
    const html = await fetchText(`https://bestgems.org/total?page=${page}`);
    gems.push(...[...html.matchAll(/href="\/gems\/([^"]+)"/g)].map((match) => match[1]));
  }

  return byPopularity([...COMMON_GEMS, ...gems]);
}
