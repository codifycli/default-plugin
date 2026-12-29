import { byPopularity } from '../../../utils/completions.js';

// Local OpenAI compatible servers on their default ports, then OpenRouter
export default byPopularity([
  'http://127.0.0.1:11434/v1', 'http://127.0.0.1:1234/v1', 'http://127.0.0.1:8000/v1', 'http://127.0.0.1:8080/v1',
  'https://openrouter.ai/api/v1',
]);
