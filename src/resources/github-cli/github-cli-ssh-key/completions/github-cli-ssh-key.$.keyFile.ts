import { SSH_PUBLIC_KEYS } from '../../../../utils/completion-lists.js';
import { byPopularity } from '../../../../utils/completions.js';

export default byPopularity(SSH_PUBLIC_KEYS);
