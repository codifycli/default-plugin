import { byPopularity } from '../../../../utils/completions.js';
import { IMAGE_NAMES } from '../ec2-utils.js';

export default byPopularity([...IMAGE_NAMES]);
