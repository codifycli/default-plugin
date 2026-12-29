import { byPopularity } from '../../../utils/completions.js';

// From Hermes' cli-config.yaml.example
export default byPopularity([
  'auto', 'openrouter', 'anthropic', 'nous', 'openai-codex', 'gemini', 'lmstudio', 'custom', 'ollama', 'nous-api',
  'zai', 'kimi-coding', 'minimax', 'minimax-cn', 'huggingface', 'nvidia', 'xiaomi', 'arcee', 'ollama-cloud',
  'deepinfra', 'kilocode', 'ai-gateway', 'azure-foundry', 'vllm', 'llamacpp',
]);
