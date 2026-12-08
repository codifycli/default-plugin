import { byPopularity, RankedCompletions } from '../../../utils/completions.js';

/** Hugging Face models Ollama can run (GGUF repos), most downloaded first. */
export default async function loadHuggingfaceRepos(): Promise<RankedCompletions> {
  const response = await fetch('https://huggingface.co/api/models?apps=ollama&sort=downloads&direction=-1&limit=1000');
  if (!response.ok) {
    throw new Error(`Hugging Face API returned ${response.status}`);
  }

  const models = await response.json() as Array<{ id?: string }>;
  return byPopularity(models.map((model) => model.id).filter((id): id is string => Boolean(id)));
}
