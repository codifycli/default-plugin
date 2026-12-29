import { byPopularity, RankedCompletions } from '../../../utils/completions.js';
import { fetchText, mapLimit } from '../../../utils/fetch-list.js';

/** The models of LM Studio's catalog, in its order. It lists families (qwen3), whose pages link their models. */
export default async function loadLmStudioModels(): Promise<RankedCompletions> {
  const catalog = await fetchText('https://lmstudio.ai/models');
  const families = [...new Set([...catalog.matchAll(/href="\/models\/([\w.-]+)"/g)].map((match) => match[1]))];
  const models = await mapLimit(families, 4, async (family) => {
    const page = await fetchText(`https://lmstudio.ai/models/${family}`);
    return [...page.matchAll(/href="\/models\/([\w.-]+\/[\w.-]+)"/g)].map((match) => match[1]);
  });
  return byPopularity(models.flat());
}
