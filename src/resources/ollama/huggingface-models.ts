import path from 'node:path';

import { shellArg } from '../../utils/shell-escape.js';

/**
 * Pure helpers for importing Hugging Face models into Ollama. Everything that talks to the system lives in
 * huggingface-models-parameter.ts so these can be unit tested.
 */

export type HuggingfaceRepoFormat =
  | { kind: 'gguf'; file: string }
  | { kind: 'safetensors' }
  | { kind: 'adapter'; adapterFile: 'safetensors' | 'gguf' };

/** The quantization picked from a GGUF repo when none is configured. A good size and quality trade off. */
export const DEFAULT_GGUF_QUANTIZATION = 'Q4_K_M';

const SPLIT_GGUF = /-\d{5}-of-\d{5}\.gguf$/i;

/**
 * Parses the output of `hf models ls <repo> -R --format quiet`: one path per line, folders end with "/". Hints and
 * blank lines are dropped.
 */
export function parseRepoFileList(output: string): string[] {
  return output
    // eslint-disable-next-line no-control-regex
    .replaceAll(/\u001B\[[\d;]*m/g, '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.endsWith('/') && !/^hint:/i.test(line) && !line.startsWith('('));
}

/** The .gguf files in a repo that hold model weights (vision projectors and split files are left out). */
export function ggufWeightFiles(files: string[]): string[] {
  return files.filter((file) =>
    file.toLowerCase().endsWith('.gguf')
    && !path.basename(file).toLowerCase().includes('mmproj')
    && !SPLIT_GGUF.test(file)
  );
}

/**
 * Picks the GGUF file to import. With a quantization (e.g. "Q4_K_M", "q8_0"), the file whose name contains it. Without
 * one, Q4_K_M when the repo has it, else the only file. Throws with the available choices when it can't decide.
 */
export function chooseGgufFile(repo: string, files: string[], quantization?: string): string {
  const candidates = ggufWeightFiles(files);
  const hasSplitFiles = files.some((file) => SPLIT_GGUF.test(file));

  if (candidates.length === 0) {
    throw new Error(hasSplitFiles
      ? `${repo} only has GGUF files split into parts, which Ollama can't import. Use a repo with single-file GGUFs.`
      : `${repo} has no GGUF files.`);
  }

  const wanted = quantization ?? DEFAULT_GGUF_QUANTIZATION;
  const matches = candidates.filter((file) => quantizationOf(file) === wanted.toUpperCase());
  if (matches.length === 1) {
    return matches[0];
  }

  if (matches.length === 0 && !quantization && candidates.length === 1) {
    return candidates[0];
  }

  const available = candidates.map((file) => quantizationOf(file) ?? path.basename(file)).join(', ');
  if (matches.length > 1) {
    throw new Error(`${repo} has more than one ${wanted.toUpperCase()} GGUF file (${matches.join(', ')}).`);
  }

  throw new Error(quantization
    ? `${repo} has no ${quantization} GGUF file. Pick one of: ${available}.`
    : `${repo} has several GGUF files and none is ${DEFAULT_GGUF_QUANTIZATION}. Set quantization to one of: ${available}.`);
}

/** The quantization in a GGUF file name ("Llama-3.2-1B-Instruct-Q4_K_M.gguf" => "Q4_K_M"), upper case. */
export function quantizationOf(file: string): string | undefined {
  const name = path.basename(file, path.extname(file));
  const match = name.match(/(?:^|[-_.])((?:I?Q\d+(?:_[\dA-Z]+)*)|F16|BF16|F32)$/i);
  return match?.[1].toUpperCase();
}

/**
 * Works out what kind of model a repo holds from its file list:
 * - a LoRA adapter (adapter_config.json), imported on top of its base model
 * - GGUF weights, preferred when a repo has both: a smaller download that Ollama runs for more architectures
 * - safetensors weights (a full fine-tune), converted by `ollama create`
 */
export function detectRepoFormat(repo: string, files: string[], quantization?: string): HuggingfaceRepoFormat {
  const names = new Set(files.map((file) => file.toLowerCase()));

  if (names.has('adapter_config.json')) {
    const hasSafetensors = files.some((file) => /^adapter_model.*\.safetensors$/i.test(file));
    if (hasSafetensors) {
      return { kind: 'adapter', adapterFile: 'safetensors' };
    }

    if (ggufWeightFiles(files).length > 0) {
      return { kind: 'adapter', adapterFile: 'gguf' };
    }

    throw new Error(`${repo} is a LoRA adapter without safetensors or GGUF weights, which Ollama can't import.`);
  }

  if (ggufWeightFiles(files).length > 0 || files.some((file) => SPLIT_GGUF.test(file))) {
    return { kind: 'gguf', file: chooseGgufFile(repo, files, quantization) };
  }

  if (names.has('config.json') && files.some((file) => file.toLowerCase().endsWith('.safetensors'))) {
    return { kind: 'safetensors' };
  }

  throw new Error(
    `${repo} has no GGUF or safetensors weights that Ollama can import. `
    + 'Look for a GGUF version of the model on Hugging Face (search for the model name with "GGUF").'
  );
}

/** Files to leave out when downloading safetensors weights: other formats of the same weights. */
export const SAFETENSORS_EXCLUDES = ['*.gguf', '*.bin', '*.pt', '*.pth', '*.onnx', '*.h5', '*.msgpack', '*.ot', 'original/*'];

/** The base model of a LoRA adapter, from its adapter_config.json. */
export function adapterBaseModel(adapterConfig: string): string | undefined {
  try {
    const parsed = JSON.parse(adapterConfig) as { base_model_name_or_path?: unknown };
    return typeof parsed.base_model_name_or_path === 'string' && parsed.base_model_name_or_path.length > 0
      ? parsed.base_model_name_or_path
      : undefined;
  } catch {
    return undefined;
  }
}

/** A Hugging Face repo id ("owner/name") as opposed to an Ollama model name ("llama3.2:1b"). */
export function isHuggingfaceRepo(value: string): boolean {
  return /^[\w.-]+\/[\w.-]+$/.test(value) && !value.includes(':');
}

export interface ModelSettings {
  systemPrompt?: string;
  contextLength?: number;
}

/** Builds a Modelfile. `from` is a path or a model name, `adapter` an optional path. */
export function buildModelfile(from: string, adapter: string | undefined, settings: ModelSettings): string {
  const lines = [`FROM ${from}`];
  if (adapter) {
    lines.push(`ADAPTER ${adapter}`);
  }

  return withSettings(lines.join('\n'), settings);
}

/**
 * Replaces the system prompt and context length in a Modelfile from `ollama show --modelfile`, keeping everything
 * else (the FROM blobs, template, other parameters). Used to change them without downloading the weights again.
 */
export function replaceModelfileSettings(modelfile: string, settings: ModelSettings): string {
  const kept: string[] = [];
  const lines = modelfile.split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const instruction = line.trim().split(/\s+/)[0]?.toUpperCase();

    if (instruction === 'SYSTEM') {
      i = endOfInstruction(lines, i);
      continue;
    }

    if (instruction === 'PARAMETER' && /^\s*PARAMETER\s+num_ctx\s/i.test(line)) {
      continue;
    }

    // Keep multi-line values (TEMPLATE """...""") together.
    const end = endOfInstruction(lines, i);
    kept.push(...lines.slice(i, end + 1));
    i = end;
  }

  return withSettings(kept.join('\n').trimEnd(), settings);
}

/** Reads the system prompt and context length from a Modelfile. */
export function readModelfileSettings(modelfile: string): ModelSettings {
  const result: ModelSettings = {};
  const lines = modelfile.split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const system = line.match(/^\s*SYSTEM\s+(.*)$/i);
    if (system) {
      const end = endOfInstruction(lines, i);
      result.systemPrompt = unquote([system[1], ...lines.slice(i + 1, end + 1)].join('\n'));
      i = end;
      continue;
    }

    const numCtx = line.match(/^\s*PARAMETER\s+num_ctx\s+(\d+)\s*$/i);
    if (numCtx) {
      result.contextLength = Number.parseInt(numCtx[1], 10);
    }
  }

  return result;
}

function withSettings(modelfile: string, settings: ModelSettings): string {
  const lines = [modelfile];
  if (settings.contextLength !== undefined) {
    lines.push(`PARAMETER num_ctx ${settings.contextLength}`);
  }

  if (settings.systemPrompt !== undefined && settings.systemPrompt.length > 0) {
    lines.push(`SYSTEM """${settings.systemPrompt}"""`);
  }

  return lines.join('\n') + '\n';
}

/** The index of the last line of the instruction starting at `start` (a """ value can span lines). */
function endOfInstruction(lines: string[], start: number): number {
  const firstLine = lines[start];
  const opening = firstLine.indexOf('"""');
  if (opening === -1 || firstLine.indexOf('"""', opening + 3) !== -1) {
    return start;
  }

  for (let i = start + 1; i < lines.length; i++) {
    if (lines[i].includes('"""')) {
      return i;
    }
  }

  return lines.length - 1;
}

function unquote(value: string): string {
  const trimmed = value.trim();
  if (trimmed.startsWith('"""') && trimmed.endsWith('"""') && trimmed.length >= 6) {
    return trimmed.slice(3, -3);
  }

  if (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) {
    return trimmed.slice(1, -1);
  }

  return trimmed;
}

/** Folder name for a repo's download ("owner/name" => "owner--name"). */
export function downloadFolderName(repo: string): string {
  return repo.replaceAll('/', '--');
}

/**
 * Model names from Ollama's manifest files, for when the server isn't running. Paths are relative to the manifests
 * folder: <host>/<namespace>/<model>/<tag>. Models from the Ollama library (registry.ollama.ai/library) are listed
 * without the host and namespace, like `ollama list` does.
 */
export function modelNamesFromManifestPaths(paths: string[]): string[] {
  const names: string[] = [];
  for (const manifest of paths) {
    const parts = manifest.split(/[/\\]/).filter(Boolean);
    if (parts.length < 4) {
      continue;
    }

    const tag = parts.at(-1)!;
    const model = parts.at(-2)!;
    const namespace = parts.slice(1, -2).join('/');
    const host = parts[0];

    if (host === 'registry.ollama.ai') {
      names.push(namespace === 'library' ? `${model}:${tag}` : `${namespace}/${model}:${tag}`);
    } else {
      names.push(`${host}/${namespace}/${model}:${tag}`);
    }
  }

  return names;
}

/** "llama3.2" and "llama3.2:latest" are the same model. */
export function normalizeModelName(name: string): string {
  const lastSegment = name.split('/').at(-1) ?? name;
  return lastSegment.includes(':') ? name : `${name}:latest`;
}

/**
 * The quantization types `ollama create --quantize` lists when it rejects one. Ollama 0.34.1 and newer quantize
 * safetensors with MLX and only take its types: `unsupported --quantize "q8_0": supported types are int4, int8, ...`.
 */
export function parseSupportedQuantizeTypes(output: string): string[] | undefined {
  const match = output.match(/unsupported --quantize[^\n]*?supported types are:?\s*([\w ,]+)/i);
  if (!match) {
    return undefined;
  }

  const types = match[1].split(/[\s,]+/).map((type) => type.trim().toLowerCase()).filter(Boolean);
  return types.length > 0 ? types : undefined;
}

/**
 * The type from `supported` that matches a llama.cpp style quantization ("q8_0" => "int8", "q4_K_M" => "int4"), so
 * configs written for older Ollama versions keep working. Undefined when there is no close match.
 */
export function matchQuantizeType(quantization: string, supported: string[]): string | undefined {
  const wanted = quantization.toLowerCase();
  if (supported.includes(wanted)) {
    return wanted;
  }

  const bits = wanted.match(/^i?q(\d)/)?.[1];
  const equivalent = bits === '8' ? 'int8' : bits === '4' ? 'int4' : undefined;
  return equivalent && supported.includes(equivalent) ? equivalent : undefined;
}

/**
 * Whether `ollama run` failed because Ollama's MLX runner can't load the model (it supports fewer tokenizers and
 * architectures than the GGUF runner): `Error: 500 Internal Server Error: mlx runner failed: Error: parse tokenizer: ...`.
 */
export function isMlxRunnerFailure(output: string): boolean {
  return /mlx runner failed/i.test(output);
}

/**
 * The URL of the Ollama server, from OLLAMA_HOST like the ollama CLI ("0.0.0.0:11434", "http://box:8080", "box").
 * A server listening on every interface (0.0.0.0) is reached on 127.0.0.1.
 */
export function ollamaBaseUrl(host?: string): string {
  const value = host?.trim();
  if (!value) {
    return 'http://127.0.0.1:11434';
  }

  const url = new URL(/^https?:\/\//i.test(value) ? value : `http://${value}`);
  if (url.hostname === '0.0.0.0' || url.hostname === '[::]') {
    url.hostname = '127.0.0.1';
  }

  if (!url.port && !/^https?:\/\/[^/]+:\d+/i.test(value)) {
    url.port = url.protocol === 'https:' ? '443' : '11434';
  }

  return `${url.protocol}//${url.host}${url.pathname.replace(/\/+$/, '')}`;
}

/** llama.cpp's source, for its convert_hf_to_gguf.py (which needs the rest of the repo next to it). */
export const LLAMA_CPP_TARBALL_URL = 'https://github.com/ggml-org/llama.cpp/archive/refs/heads/master.tar.gz';

/**
 * The command that converts a safetensors model to a GGUF with llama.cpp's converter: 16 bit, or 8 bit (q8_0) when
 * asked. uv installs the converter's requirements (PyTorch, transformers) in a cached environment on Python 3.12,
 * which they support.
 */
export function llamaCppConvertCommand(llamaCppDir: string, modelDir: string, outFile: string, outType: 'f16' | 'q8_0' = 'f16'): string {
  const requirements = path.join(llamaCppDir, 'requirements', 'requirements-convert_hf_to_gguf.txt');
  const script = path.join(llamaCppDir, 'convert_hf_to_gguf.py');
  return `uv run --no-project --python 3.12 --with-requirements ${shellArg(requirements)} python ${shellArg(script)} ${shellArg(modelDir)} --outfile ${shellArg(outFile)} --outtype ${outType}`;
}
