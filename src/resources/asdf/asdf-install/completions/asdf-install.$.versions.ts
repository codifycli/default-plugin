import { byPopularity } from '../../../../utils/completions.js';

// The releases depend on the plugin, so only the keyword is known here
export default byPopularity(['latest']);
