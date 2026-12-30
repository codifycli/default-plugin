import { MYSQL_HOSTS } from '../../../utils/completion-lists.js';
import { byPopularity } from '../../../utils/completions.js';

export default byPopularity(MYSQL_HOSTS);
