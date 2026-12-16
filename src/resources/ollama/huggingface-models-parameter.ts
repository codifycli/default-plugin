import { getPty, Plan, SpawnStatus, StatefulParameter, Utils, z } from '@codifycli/plugin-core';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import {
  adapterBaseModel,
  buildModelfile,
  detectRepoFormat,
  downloadFolderName,
  isMlxRunnerFailure,
  ollamaBaseUrl,
  ggufWeightFiles,
  chooseGgufFile,
  isHuggingfaceRepo,
  LLAMA_CPP_TARBALL_URL,
  llamaCppConvertCommand,
  matchQuantizeType,
  normalizeModelName,
  parseRepoFileList,
  parseSupportedQuantizeTypes,
  readModelfileSettings,
  replaceModelfileSettings,
  SAFETENSORS_EXCLUDES,
} from './huggingface-models.js';
import { ensureOllamaServerRunning, listInstalledModels } from './ollama-server.js';
import { shellArg } from '../../utils/shell-escape.js';
import { downloadFile } from '../../utils/download.js';

export const huggingfaceModelSchema = z.object({
  repo: z.string()
    .regex(/^[\w.-]+\/[\w.-]+$/)
    .describe('Hugging Face repo to import, as "owner/name" (e.g. "bartowski/Llama-3.2-1B-Instruct-GGUF"). GGUF weights, full fine-tunes in safetensors and LoRA adapters are detected from the repo\'s files.'),
  name: z.string()
    .regex(/^[a-zA-Z0-9][\w.-]*(:[\w.-]+)?$/)
    .describe('Name of the model in Ollama, used with `ollama run <name>` and in API requests (e.g. "support-bot").'),
  quantization: z.string()
    .regex(/^\w+$/)
    .optional()
    .describe('For GGUF repos, the file to import, by quantization (e.g. "Q4_K_M", the default, or "Q8_0"). For safetensors weights, what `ollama create --quantize` converts them to (e.g. "int4" or "int8" on Ollama 0.34.1 and newer, "q4_K_M" or "q8_0" before; Codify uses the matching type of the installed Ollama); left out, they are kept at full precision.'),
  baseModel: z.string()
    .regex(/^[\w./:-]+$/)
    .optional()
    .describe('For LoRA adapters, the model the adapter was trained on: an Ollama model (e.g. "llama3.2:1b") or a Hugging Face repo. Defaults to the base model named in the adapter\'s adapter_config.json.'),
  systemPrompt: z.string()
    .refine((value) => !value.includes('"""'), 'The system prompt can\'t contain """')
    .optional()
    .describe('System prompt baked into the model (Modelfile SYSTEM). Can\'t contain """.'),
  contextLength: z.number()
    .int()
    .positive()
    .optional()
    .describe('Context window in tokens (Modelfile PARAMETER num_ctx), e.g. 8192. Longer contexts use more memory.'),
});

export type HuggingfaceModel = z.infer<typeof huggingfaceModelSchema>;

type Source = Pick<HuggingfaceModel, 'repo' | 'quantization' | 'baseModel'>;

/** Remembers which repo each model came from, so a changed repo or quantization is planned as a re-import. */
const SOURCES_FILE = path.join(os.homedir(), '.ollama', 'codify-huggingface-models.json');

/** Downloads are kept here until `ollama create` has copied them into Ollama, then deleted. */
const DOWNLOADS_FOLDER = path.join(os.homedir(), '.cache', 'codify', 'huggingface');

export class HuggingfaceModelsParameter extends StatefulParameter<any, HuggingfaceModel[]> {
  override getSettings() {
    return {
      type: 'array' as const,
      key: 'name',
    };
  }

  async refresh(desired: HuggingfaceModel[] | null): Promise<HuggingfaceModel[] | null> {
    const installed = await listInstalledModels();
    if (installed === null) {
      return null;
    }

    const installedNames = new Set(installed.map(normalizeModelName));
    const sources = await readSources();
    const desiredByName = new Map((desired ?? []).map((model) => [normalizeModelName(model.name), model]));
    const names = new Set([...desiredByName.keys(), ...Object.keys(sources)]);

    const result: HuggingfaceModel[] = [];
    for (const name of names) {
      if (!installedNames.has(name)) {
        continue;
      }

      const wanted = desiredByName.get(name);
      // Models created before Codify tracked them (or by hand) are taken to come from the configured repo.
      const source: Source = sources[name] ?? {
        repo: wanted?.repo ?? '',
        quantization: wanted?.quantization,
        baseModel: wanted?.baseModel,
      };

      // eslint-disable-next-line no-await-in-loop
      const settings = await readModelSettings(name, wanted);
      result.push(withoutUndefined({
        name: wanted?.name ?? name.replace(/:latest$/, ''),
        repo: source.repo,
        quantization: source.quantization,
        baseModel: source.baseModel,
        // Only compare the settings the config sets: a GGUF can bring its own system prompt.
        // An empty system prompt in the config means none.
        systemPrompt: wanted?.systemPrompt !== undefined ? settings.systemPrompt ?? '' : (wanted ? undefined : settings.systemPrompt),
        contextLength: !wanted || wanted.contextLength !== undefined ? settings.contextLength : undefined,
      }));
    }

    return result;
  }

  async add(models: HuggingfaceModel[], _plan: Plan<any>): Promise<void> {
    for (const model of models) {
      // eslint-disable-next-line no-await-in-loop
      await importModel(model);
    }
  }

  async modify(newValue: HuggingfaceModel[], previousValue: HuggingfaceModel[], _plan: Plan<any>): Promise<void> {
    const previousByName = new Map(previousValue.map((model) => [normalizeModelName(model.name), model]));
    const newNames = new Set(newValue.map((model) => normalizeModelName(model.name)));

    for (const model of previousValue) {
      if (!newNames.has(normalizeModelName(model.name))) {
        // eslint-disable-next-line no-await-in-loop
        await removeModel(model);
      }
    }

    for (const model of newValue) {
      const previous = previousByName.get(normalizeModelName(model.name));
      if (!previous || !isSameSource(model, previous)) {
        // eslint-disable-next-line no-await-in-loop
        await importModel(model);
      } else if ((previous.systemPrompt ?? '') !== (model.systemPrompt ?? '') || previous.contextLength !== model.contextLength) {
        // eslint-disable-next-line no-await-in-loop
        await updateSettings(model);
      }
    }
  }

  async remove(models: HuggingfaceModel[], _plan: Plan<any>): Promise<void> {
    for (const model of models) {
      // eslint-disable-next-line no-await-in-loop
      await removeModel(model);
    }
  }
}

function withoutUndefined<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T;
}

function isSameSource(a: Source, b: Source): boolean {
  return a.repo === b.repo
    && (a.quantization ?? '').toUpperCase() === (b.quantization ?? '').toUpperCase()
    && (a.baseModel ?? '') === (b.baseModel ?? '');
}

async function readModelSettings(name: string, wanted: HuggingfaceModel | undefined): Promise<Pick<HuggingfaceModel, 'contextLength' | 'systemPrompt'>> {
  const $ = getPty();
  const { status, data } = await $.spawnSafe(`ollama show ${shellArg(name)} --modelfile`);
  if (status !== SpawnStatus.SUCCESS) {
    // The server isn't running: assume the settings are as configured rather than planning a change.
    return { systemPrompt: wanted?.systemPrompt, contextLength: wanted?.contextLength };
  }

  return readModelfileSettings(data);
}

/** Downloads a repo and creates the Ollama model from it. Creating over an existing model replaces it. */
async function importModel(model: HuggingfaceModel): Promise<void> {
  const $ = getPty();
  await assertHfInstalled();
  await ensureOllamaServerRunning();

  const workDir = path.join(DOWNLOADS_FOLDER, downloadFolderName(model.repo));
  await fs.rm(workDir, { recursive: true, force: true });
  await fs.mkdir(workDir, { recursive: true });

  try {
    const files = await listRepoFiles(model.repo);
    const format = detectRepoFormat(model.repo, files, model.quantization);

    let from: string;
    let adapter: string | undefined;
    let quantize: string | undefined;

    switch (format.kind) {
      case 'gguf': {
        from = await downloadGguf(model.repo, format.file, workDir);
        break;
      }

      case 'safetensors': {
        from = await downloadSafetensors(model.repo, workDir);
        quantize = model.quantization;
        break;
      }

      case 'adapter': {
        const adapterDir = path.join(workDir, 'adapter');
        adapter = format.adapterFile === 'gguf'
          ? await downloadGguf(model.repo, chooseGgufFile(model.repo, files, model.quantization), adapterDir)
          : await downloadSafetensors(model.repo, adapterDir);

        const base = model.baseModel ?? await readAdapterBase(model.repo, adapterDir);
        from = await prepareBaseModel(base, path.join(workDir, 'base'));
        quantize = isHuggingfaceRepo(base) ? model.quantization : undefined;
        break;
      }
    }

    const modelfilePath = path.join(workDir, 'Modelfile');
    await fs.writeFile(modelfilePath, buildModelfile(from, adapter, model));

    const createCommandFor = (type?: string) => `ollama create ${shellArg(model.name)} -f ${shellArg(modelfilePath)}`
      + (type ? ` --quantize ${shellArg(type)}` : '');

    /** Converts the safetensors to a GGUF with llama.cpp and creates the model from it. */
    const importThroughLlamaCpp = async (logReason: string, errorReason: string): Promise<void> => {
      Utils.log(`${logReason}. Converting it to GGUF with llama.cpp's converter instead (downloads llama.cpp and PyTorch the first time).`);

      const eightBit = quantize !== undefined && /^(i?q8|int8)/i.test(quantize);
      const gguf = await convertWithLlamaCpp(from, workDir, eightBit ? 'q8_0' : 'f16', errorReason);
      await fs.writeFile(modelfilePath, buildModelfile(gguf, undefined, model));
      // Other quantizations go through `ollama create --quantize`, which Ollama 0.34.0 and older accept for GGUFs
      await $.spawn(createCommandFor(eightBit ? undefined : quantize), { interactive: true, cwd: workDir });
    };

    let create = await $.spawnSafe(createCommandFor(quantize), { interactive: true, cwd: workDir });

    // Ollama 0.34.1 and newer only take MLX types (int4, int8, ...). Use the one matching a llama.cpp style name.
    const supportedTypes = quantize && create.status !== SpawnStatus.SUCCESS
      ? parseSupportedQuantizeTypes(create.data)
      : undefined;
    if (quantize && supportedTypes) {
      const type = matchQuantizeType(quantize, supportedTypes);
      if (!type) {
        throw new Error(`Ollama can't quantize to "${quantize}". Set quantization to one of: ${supportedTypes.join(', ')}.`);
      }

      create = await $.spawnSafe(createCommandFor(type), { interactive: true, cwd: workDir });
    }

    if (create.status !== SpawnStatus.SUCCESS) {
      if (format.kind !== 'safetensors') {
        throw new Error(`ollama create failed for ${model.repo}:\n${create.data}`);
      }

      // Ollama converts only some architectures, and quantizes safetensors only where it has MLX (not in its Linux
      // build). llama.cpp's converter knows many more architectures and writes 8 bit GGUFs itself.
      const cantQuantize = quantize !== undefined && /MLX runtime is not available|unsupported --quantize/i.test(create.data);
      await importThroughLlamaCpp(cantQuantize
        ? `Ollama can't quantize ${model.repo} on this machine`
        : `Ollama couldn't convert ${model.repo} itself`, cantQuantize
        ? `Ollama can't quantize safetensors to "${quantize}" on this machine (it needs MLX, which Ollama ships for macOS)`
        : 'Ollama can\'t convert this model\'s architecture');
    } else if (format.kind === 'safetensors' && quantize !== undefined) {
      // Quantized safetensors become an MLX model, and `ollama create` succeeds even when Ollama's MLX runner can't
      // load it (unsupported tokenizers, like SmolLM2's "Digits" pretokenizer). Generate one token to find out.
      const loadError = await tryGenerateOneToken(model.name);
      if (loadError && isMlxRunnerFailure(loadError)) {
        await $.spawnSafe(`ollama rm ${shellArg(model.name)}`, { interactive: true });
        await importThroughLlamaCpp(
          `Ollama's MLX runner can't load ${model.repo} once quantized`,
          `Ollama's MLX runner can't load ${model.repo} once quantized`,
        );
      }
    }
  } finally {
    await fs.rm(workDir, { recursive: true, force: true });
  }

  await writeSource(model);
}

/**
 * Asks the Ollama server for a single token, which starts the model's runner (an empty prompt only loads some models).
 * Returns the server's error, or undefined when the model answered or the server couldn't be reached.
 */
async function tryGenerateOneToken(name: string): Promise<string | undefined> {
  try {
    const response = await fetch(`${ollamaBaseUrl(process.env.OLLAMA_HOST)}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: name, prompt: 'hi', stream: false, keep_alive: 0, options: { num_predict: 1 } }),
      signal: AbortSignal.timeout(300_000),
    });
    return response.ok ? undefined : await response.text();
  } catch {
    return undefined;
  }
}

/** Changes the system prompt or context length without downloading the weights again. */
async function updateSettings(model: HuggingfaceModel): Promise<void> {
  const $ = getPty();
  await ensureOllamaServerRunning();

  const { data } = await $.spawn(`ollama show ${shellArg(model.name)} --modelfile`, { interactive: true });
  const modelfile = replaceModelfileSettings(stripCommandEcho(data), model);

  const workDir = path.join(DOWNLOADS_FOLDER, downloadFolderName(model.repo));
  await fs.mkdir(workDir, { recursive: true });
  const modelfilePath = path.join(workDir, 'Modelfile');
  try {
    await fs.writeFile(modelfilePath, modelfile);
    await $.spawn(`ollama create ${shellArg(model.name)} -f ${shellArg(modelfilePath)}`, { interactive: true, cwd: workDir });
  } finally {
    await fs.rm(workDir, { recursive: true, force: true });
  }
}

async function removeModel(model: HuggingfaceModel): Promise<void> {
  const $ = getPty();
  await ensureOllamaServerRunning();
  await $.spawnSafe(`ollama rm ${shellArg(model.name)}`, { interactive: true });
  await deleteSource(model.name);
}

async function assertHfInstalled(): Promise<void> {
  const $ = getPty();
  const { status } = await $.spawnSafe('which hf', { interactive: true });
  if (status !== SpawnStatus.SUCCESS) {
    throw new Error('Importing models from Hugging Face needs the hf CLI. Add the huggingface-cli resource to your config.');
  }
}

async function listRepoFiles(repo: string): Promise<string[]> {
  const $ = getPty();
  const { status, data } = await $.spawnSafe(`hf models ls ${shellArg(repo)} -R --format quiet`, { interactive: true });
  if (status !== SpawnStatus.SUCCESS) {
    throw new Error(
      `Could not list the files of ${repo} on Hugging Face. Check the repo name. Private and gated repos need a login: `
      + `add the huggingface-cli-auth resource (and accept the model's terms on its Hugging Face page for gated models).\n${data}`
    );
  }

  return parseRepoFileList(data);
}

async function downloadGguf(repo: string, file: string, dir: string): Promise<string> {
  const $ = getPty();
  await $.spawn(`hf download ${shellArg(repo)} ${shellArg(file)} --local-dir ${shellArg(dir)}`, { interactive: true });
  return path.join(dir, file);
}

async function downloadSafetensors(repo: string, dir: string): Promise<string> {
  const $ = getPty();
  const excludes = SAFETENSORS_EXCLUDES.map((pattern) => `--exclude "${pattern}"`).join(' ');
  await $.spawn(`hf download ${shellArg(repo)} --local-dir ${shellArg(dir)} ${excludes}`, { interactive: true });
  return dir;
}

async function readAdapterBase(repo: string, adapterDir: string): Promise<string> {
  let base: string | undefined;
  try {
    base = adapterBaseModel(await fs.readFile(path.join(adapterDir, 'adapter_config.json'), 'utf8'));
  } catch {
    // Read below
  }

  if (!base) {
    throw new Error(`${repo} is a LoRA adapter that doesn't name its base model. Set baseModel to the model it was trained on.`);
  }

  return base;
}

/** The FROM of an adapter's Modelfile: a downloaded Hugging Face repo, or an Ollama model (pulled if needed). */
async function prepareBaseModel(base: string, dir: string): Promise<string> {
  const $ = getPty();
  if (!isHuggingfaceRepo(base)) {
    await $.spawn(`ollama pull ${shellArg(base)}`, { interactive: true });
    return base;
  }

  const files = await listRepoFiles(base);
  const format = detectRepoFormat(base, files);
  if (format.kind === 'adapter') {
    throw new Error(`The base model ${base} is itself an adapter. Set baseModel to the full model it was trained on.`);
  }

  if (format.kind === 'gguf') {
    if (ggufWeightFiles(files).length === 0) {
      throw new Error(`${base} has no GGUF file Ollama can import.`);
    }

    return downloadGguf(base, format.file, dir);
  }

  return downloadSafetensors(base, dir);
}

const LLAMA_CPP_FOLDER = path.join(os.homedir(), '.cache', 'codify', 'llama.cpp');

/**
 * Converts a safetensors model to a GGUF (16 or 8 bit) with llama.cpp's convert_hf_to_gguf.py, run with uv so its Python
 * dependencies (PyTorch, transformers) stay out of the user's Python. llama.cpp is kept for the next conversion.
 */
async function convertWithLlamaCpp(modelDir: string, workDir: string, outType: 'f16' | 'q8_0', reason: string): Promise<string> {
  const $ = getPty();

  if ((await $.spawnSafe('which uv', { interactive: true })).status !== SpawnStatus.SUCCESS) {
    throw new Error(`${reason}. Converting it with llama.cpp needs uv: add the uv resource to your config, or use a GGUF version of the model.`);
  }

  if (!(await fs.stat(path.join(LLAMA_CPP_FOLDER, 'convert_hf_to_gguf.py')).catch(() => null))) {
    await fs.rm(LLAMA_CPP_FOLDER, { recursive: true, force: true });
    await fs.mkdir(LLAMA_CPP_FOLDER, { recursive: true });
    const tarball = path.join(workDir, 'llama.cpp.tar.gz');
    await downloadFile(LLAMA_CPP_TARBALL_URL, tarball);
    await $.spawn(`tar -xzf ${shellArg(tarball)} --strip-components=1 -C ${shellArg(LLAMA_CPP_FOLDER)}`);
    await fs.rm(tarball, { force: true });
  }

  const outFile = path.join(workDir, `model-${outType}.gguf`);
  await $.spawn(llamaCppConvertCommand(LLAMA_CPP_FOLDER, modelDir, outFile, outType), { interactive: true, cwd: LLAMA_CPP_FOLDER });
  return outFile;
}

/** `$.spawn` output can start with the command line in some shells. Keep from the Modelfile's first line. */
function stripCommandEcho(output: string): string {
  const start = output.search(/^(#|FROM\s)/m);
  return start > 0 ? output.slice(start) : output;
}

async function readSources(): Promise<Record<string, Source>> {
  try {
    return JSON.parse(await fs.readFile(SOURCES_FILE, 'utf8')) as Record<string, Source>;
  } catch {
    return {};
  }
}

async function writeSource(model: HuggingfaceModel): Promise<void> {
  const sources = await readSources();
  sources[normalizeModelName(model.name)] = withoutUndefined({
    repo: model.repo,
    quantization: model.quantization,
    baseModel: model.baseModel,
  });
  await fs.mkdir(path.dirname(SOURCES_FILE), { recursive: true });
  await fs.writeFile(SOURCES_FILE, JSON.stringify(sources, null, 2));
}

async function deleteSource(name: string): Promise<void> {
  const sources = await readSources();
  delete sources[normalizeModelName(name)];
  await fs.writeFile(SOURCES_FILE, JSON.stringify(sources, null, 2)).catch(() => {});
}
