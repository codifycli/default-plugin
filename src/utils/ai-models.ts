import { byPopularity, RankedCompletions } from './completions.js';
import { fetchJson } from './fetch-list.js';

/** The providers people have keys for. models.dev lists hundreds, most of them resellers of the same models. */
const PROVIDERS = [
  'anthropic', 'openai', 'google', 'openrouter', 'opencode', 'github-copilot', 'xai', 'deepseek', 'mistral', 'groq',
  'amazon-bedrock', 'lmstudio', 'ollama-cloud', 'cerebras', 'moonshotai', 'zai', 'minimax', 'nvidia', 'huggingface',
];

interface Model {
  id: string;
  release_date?: string;
  tool_call?: boolean;
}

/** Models as provider/model (anthropic/claude-sonnet-5-5), the way opencode and OpenClaw name them. From models.dev. */
export async function loadProviderModels(): Promise<RankedCompletions> {
  const providers = await fetchJson<Record<string, { models: Record<string, Model> }>>('https://models.dev/api.json');
  return byPopularity(PROVIDERS.flatMap((provider) =>
    Object.values(providers[provider]?.models ?? {})
      // An agent needs a model that calls tools
      .filter((model) => model.tool_call)
      .sort((a, b) => (b.release_date ?? '').localeCompare(a.release_date ?? ''))
      .map((model) => `${provider}/${model.id}`)));
}

/** OpenRouter's models (anthropic/claude-sonnet-5.5), newest first. */
export async function loadOpenRouterModels(): Promise<string[]> {
  const { data } = await fetchJson<{ data: Array<{ created: number; id: string }> }>('https://openrouter.ai/api/v1/models');
  return data.sort((a, b) => b.created - a.created).map((model) => model.id);
}
