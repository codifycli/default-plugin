import { byPopularity } from '../../../utils/completions.js';

// The providers built into Codex
export default byPopularity([
  'openai', 'ollama', 'lmstudio', 'amazon-bedrock', 'ollama-chat', 'amazon-bedrock-runtime', 'gcp',
]);
