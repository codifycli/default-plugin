import { byPopularity } from '../../../utils/completions.js';

export default byPopularity([
  '--preview \'bat --color=always {}\'',
  '--preview \'bat -n --color=always {}\' --bind \'ctrl-/:change-preview-window(down|hidden|)\'',
  '--walker-skip .git,node_modules,target',
]);
