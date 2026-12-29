import { byPopularity } from '../../../../utils/completions.js';

// The formats aws configure takes
export default byPopularity(['json', 'yaml', 'yaml-stream', 'text', 'table']);
