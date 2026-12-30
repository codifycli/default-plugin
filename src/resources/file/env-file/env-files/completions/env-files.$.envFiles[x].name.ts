import { ENV_FILE_NAMES } from '../../../../../utils/completion-lists.js';
import { byPopularity } from '../../../../../utils/completions.js';

export default byPopularity(ENV_FILE_NAMES);
