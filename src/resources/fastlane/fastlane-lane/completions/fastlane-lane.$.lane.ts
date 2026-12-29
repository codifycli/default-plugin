import { byPopularity } from '../../../../utils/completions.js';

// The lanes fastlane-project writes, then names many Fastfiles use
export default byPopularity([
  'ios testflight', 'android firebase', 'ios beta', 'android beta', 'ios release', 'android release', 'ios test',
  'android test', 'ios screenshots',
]);
