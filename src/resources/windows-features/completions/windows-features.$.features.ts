import { COMMON_FEATURES } from '../features-utils.js';

// Windows has no public list of its optional features (they differ by edition): the ones developers turn on most
export default async function loadWindowsFeatures(): Promise<string[]> {
  return COMMON_FEATURES;
}
