import { ArrayStatefulParameter, getPty, Plan } from '@codifycli/plugin-core';

import { normalizeModelName } from './huggingface-models.js';
import { OllamaConfig } from './ollama.js';
import { ensureOllamaServerRunning, listInstalledModels } from './ollama-server.js';
import { shellArg } from '../../utils/shell-escape.js';

export class ModelsParameter extends ArrayStatefulParameter<OllamaConfig, string> {

  override getSettings() {
    return {
      type: 'array' as const,
      // "llama3.2" is the same model as "llama3.2:latest"
      isElementEqual: (desired: string, current: string) => normalizeModelName(desired) === normalizeModelName(current),
    };
  }

  async refresh(_desired: string[] | null): Promise<string[] | null> {
    return listInstalledModels();
  }

  async addItem(item: string, _plan: Plan<OllamaConfig>): Promise<void> {
    const $ = getPty();
    await ensureOllamaServerRunning();
    await $.spawn(`ollama pull ${shellArg(item)}`, { interactive: true });
  }

  async removeItem(item: string, _plan: Plan<OllamaConfig>): Promise<void> {
    const $ = getPty();
    await ensureOllamaServerRunning();
    await $.spawn(`ollama rm ${shellArg(item)}`, { interactive: true });
  }
}
