import { describe, expect, it } from 'vitest';

import {
  adapterBaseModel,
  buildModelfile,
  chooseGgufFile,
  detectRepoFormat,
  isHuggingfaceRepo,
  isMlxRunnerFailure,
  llamaCppConvertCommand,
  ollamaBaseUrl,
  matchQuantizeType,
  modelNamesFromManifestPaths,
  normalizeModelName,
  parseRepoFileList,
  parseSupportedQuantizeTypes,
  quantizationOf,
  readModelfileSettings,
  replaceModelfileSettings,
} from './huggingface-models.js';

const ggufRepo = [
  '.gitattributes',
  'README.md',
  'Llama-3.2-1B-Instruct-Q4_K_M.gguf',
  'Llama-3.2-1B-Instruct-Q8_0.gguf',
  'Llama-3.2-1B-Instruct-IQ4_XS.gguf',
  'Llama-3.2-1B-Instruct-f16.gguf',
];

describe('parseRepoFileList', () => {
  it('keeps file paths and drops folders, hints and blank lines', () => {
    const output = [
      '\u001B[90mHint: The `hf-cli` skill is not installed.\u001B[0m',
      'config.json',
      'model-00001-of-00002.safetensors',
      'original/',
      'original/params.json',
      '',
    ].join('\n');

    expect(parseRepoFileList(output)).toEqual(['config.json', 'model-00001-of-00002.safetensors', 'original/params.json']);
  });
});

describe('quantizationOf', () => {
  it.each([
    ['Llama-3.2-1B-Instruct-Q4_K_M.gguf', 'Q4_K_M'],
    ['model.q8_0.gguf', 'Q8_0'],
    ['Llama-3.2-1B-Instruct-IQ4_XS.gguf', 'IQ4_XS'],
    ['Llama-3.2-1B-Instruct-f16.gguf', 'F16'],
    ['subdir/model-BF16.gguf', 'BF16'],
    ['model.gguf', undefined],
  ])('%s => %s', (file, expected) => {
    expect(quantizationOf(file)).toBe(expected);
  });
});

describe('chooseGgufFile', () => {
  it('picks Q4_K_M by default', () => {
    expect(chooseGgufFile('a/b', ggufRepo)).toBe('Llama-3.2-1B-Instruct-Q4_K_M.gguf');
  });

  it('picks the requested quantization, ignoring case', () => {
    expect(chooseGgufFile('a/b', ggufRepo, 'q8_0')).toBe('Llama-3.2-1B-Instruct-Q8_0.gguf');
  });

  it('picks the only file when there is no Q4_K_M', () => {
    expect(chooseGgufFile('a/b', ['README.md', 'my-finetune.gguf'])).toBe('my-finetune.gguf');
  });

  it('leaves out vision projectors', () => {
    expect(chooseGgufFile('a/b', ['mmproj-model-f16.gguf', 'model-Q5_K_M.gguf'])).toBe('model-Q5_K_M.gguf');
  });

  it('lists the choices when the quantization is missing', () => {
    expect(() => chooseGgufFile('a/b', ggufRepo, 'Q2_K')).toThrow(/no Q2_K GGUF file\. Pick one of: Q4_K_M, Q8_0, IQ4_XS, F16/);
  });

  it('asks for a quantization when several files and none is Q4_K_M', () => {
    expect(() => chooseGgufFile('a/b', ['m-Q8_0.gguf', 'm-Q6_K.gguf'])).toThrow(/Set quantization to one of: Q8_0, Q6_K/);
  });

  it('explains that split files are not supported', () => {
    expect(() => chooseGgufFile('a/b', ['m-Q4_K_M-00001-of-00002.gguf', 'm-Q4_K_M-00002-of-00002.gguf']))
      .toThrow(/split into parts/);
  });
});

describe('detectRepoFormat', () => {
  it('detects GGUF repos', () => {
    expect(detectRepoFormat('a/b', ggufRepo)).toEqual({ kind: 'gguf', file: 'Llama-3.2-1B-Instruct-Q4_K_M.gguf' });
  });

  it('detects full fine-tunes in safetensors', () => {
    expect(detectRepoFormat('a/b', [
      'config.json', 'generation_config.json', 'model-00001-of-00002.safetensors', 'model-00002-of-00002.safetensors',
      'tokenizer.json', 'tokenizer_config.json',
    ])).toEqual({ kind: 'safetensors' });
  });

  it('prefers GGUF when a repo has both', () => {
    expect(detectRepoFormat('a/b', ['config.json', 'model.safetensors', 'model-Q4_K_M.gguf']))
      .toEqual({ kind: 'gguf', file: 'model-Q4_K_M.gguf' });
  });

  it('detects LoRA adapters', () => {
    expect(detectRepoFormat('a/b', ['adapter_config.json', 'adapter_model.safetensors', 'README.md']))
      .toEqual({ kind: 'adapter', adapterFile: 'safetensors' });
    expect(detectRepoFormat('a/b', ['adapter_config.json', 'adapter-f16.gguf']))
      .toEqual({ kind: 'adapter', adapterFile: 'gguf' });
  });

  it('rejects repos without weights Ollama can import', () => {
    expect(() => detectRepoFormat('a/b', ['config.json', 'pytorch_model.bin'])).toThrow(/GGUF version/);
  });
});

describe('adapterBaseModel', () => {
  it('reads base_model_name_or_path', () => {
    expect(adapterBaseModel('{"base_model_name_or_path": "meta-llama/Llama-3.2-1B-Instruct", "r": 16}'))
      .toBe('meta-llama/Llama-3.2-1B-Instruct');
  });

  it('returns undefined when it is missing or the file is invalid', () => {
    expect(adapterBaseModel('{"r": 16}')).toBeUndefined();
    expect(adapterBaseModel('not json')).toBeUndefined();
  });
});

describe('isHuggingfaceRepo', () => {
  it('tells repo ids from Ollama model names', () => {
    expect(isHuggingfaceRepo('meta-llama/Llama-3.2-1B-Instruct')).toBe(true);
    expect(isHuggingfaceRepo('llama3.2:1b')).toBe(false);
    expect(isHuggingfaceRepo('llama3.2')).toBe(false);
    expect(isHuggingfaceRepo('library/llama3.2:1b')).toBe(false);
  });
});

describe('buildModelfile', () => {
  it('writes FROM, ADAPTER and the settings', () => {
    expect(buildModelfile('/tmp/base', '/tmp/adapter', { systemPrompt: 'You are a pirate.', contextLength: 8192 })).toBe(
      'FROM /tmp/base\nADAPTER /tmp/adapter\nPARAMETER num_ctx 8192\nSYSTEM """You are a pirate."""\n'
    );
  });

  it('writes only FROM without settings', () => {
    expect(buildModelfile('/tmp/model.gguf', undefined, {})).toBe('FROM /tmp/model.gguf\n');
  });
});

const shownModelfile = `# Modelfile generated by "ollama show"
# To build a new Modelfile based on this, replace FROM with:
# FROM my-finetune:latest

FROM /home/me/.ollama/models/blobs/sha256-abc
TEMPLATE """{{ if .System }}<|system|>
{{ .System }}{{ end }}<|user|>
{{ .Prompt }}"""
SYSTEM """You are helpful.
Answer briefly."""
PARAMETER num_ctx 4096
PARAMETER stop <|user|>
LICENSE """MIT"""
`;

describe('readModelfileSettings', () => {
  it('reads a multi-line system prompt and the context length', () => {
    expect(readModelfileSettings(shownModelfile)).toEqual({
      systemPrompt: 'You are helpful.\nAnswer briefly.',
      contextLength: 4096,
    });
  });

  it('reads a single-line system prompt', () => {
    expect(readModelfileSettings('FROM x\nSYSTEM """Be nice."""\n')).toEqual({ systemPrompt: 'Be nice.' });
  });

  it('returns nothing when unset', () => {
    expect(readModelfileSettings('FROM x\n')).toEqual({});
  });
});

describe('replaceModelfileSettings', () => {
  it('replaces the system prompt and context length and keeps the rest', () => {
    const result = replaceModelfileSettings(shownModelfile, { systemPrompt: 'You are a pirate.', contextLength: 8192 });

    expect(result).toContain('FROM /home/me/.ollama/models/blobs/sha256-abc');
    expect(result).toContain('TEMPLATE """{{ if .System }}<|system|>\n{{ .System }}{{ end }}<|user|>\n{{ .Prompt }}"""');
    expect(result).toContain('PARAMETER stop <|user|>');
    expect(result).toContain('LICENSE """MIT"""');
    expect(result).not.toContain('You are helpful.');
    expect(result).not.toContain('num_ctx 4096');
    expect(readModelfileSettings(result)).toEqual({ systemPrompt: 'You are a pirate.', contextLength: 8192 });
  });

  it('removes the settings when they are no longer set', () => {
    expect(readModelfileSettings(replaceModelfileSettings(shownModelfile, {}))).toEqual({});
  });
});

describe('modelNamesFromManifestPaths', () => {
  it('names library, namespaced and other registry models like ollama list', () => {
    expect(modelNamesFromManifestPaths([
      'registry.ollama.ai/library/llama3.2/latest',
      'registry.ollama.ai/library/my-finetune/latest',
      'registry.ollama.ai/someone/model/7b',
      'hf.co/bartowski/Llama-3.2-1B-Instruct-GGUF/Q4_K_M',
      'too/short',
    ])).toEqual([
      'llama3.2:latest',
      'my-finetune:latest',
      'someone/model:7b',
      'hf.co/bartowski/Llama-3.2-1B-Instruct-GGUF:Q4_K_M',
    ]);
  });
});

describe('normalizeModelName', () => {
  it('adds the latest tag when there is none', () => {
    expect(normalizeModelName('llama3.2')).toBe('llama3.2:latest');
    expect(normalizeModelName('llama3.2:1b')).toBe('llama3.2:1b');
    expect(normalizeModelName('hf.co/a/b')).toBe('hf.co/a/b:latest');
    expect(normalizeModelName('hf.co/a/b:Q4_K_M')).toBe('hf.co/a/b:Q4_K_M');
  });
});

describe('llamaCppConvertCommand', () => {
  it('runs the converter with its requirements through uv', () => {
    expect(llamaCppConvertCommand('/home/me/.cache/codify/llama.cpp', '/tmp/model', '/tmp/model-f16.gguf')).toBe(
      "uv run --no-project --python 3.12 --with-requirements '/home/me/.cache/codify/llama.cpp/requirements/requirements-convert_hf_to_gguf.txt' "
      + "python '/home/me/.cache/codify/llama.cpp/convert_hf_to_gguf.py' '/tmp/model' --outfile '/tmp/model-f16.gguf' --outtype f16"
    );
  });

  it('can write an 8 bit GGUF', () => {
    expect(llamaCppConvertCommand('/llama.cpp', '/tmp/model', '/tmp/model-q8_0.gguf', 'q8_0')).toMatch(/--outtype q8_0$/);
  });
});

describe('parseSupportedQuantizeTypes', () => {
  it('reads the types Ollama lists when it rejects one', () => {
    const output = 'Error: unsupported --quantize "q8_0": supported types are int4, int8, nvfp4, mxfp4, mxfp8\r\n';
    expect(parseSupportedQuantizeTypes(output)).toEqual(['int4', 'int8', 'nvfp4', 'mxfp4', 'mxfp8']);
  });

  it('is undefined for other errors', () => {
    expect(parseSupportedQuantizeTypes('Error: unsupported architecture "Foo"')).toBeUndefined();
  });
});

describe('matchQuantizeType', () => {
  const supported = ['int4', 'int8', 'nvfp4', 'mxfp4', 'mxfp8'];

  it.each([
    ['q8_0', 'int8'],
    ['Q8_0', 'int8'],
    ['q4_K_M', 'int4'],
    ['q4_0', 'int4'],
    ['int8', 'int8'],
    ['MXFP4', 'mxfp4'],
  ])('%s => %s', (quantization, expected) => {
    expect(matchQuantizeType(quantization, supported)).toBe(expected);
  });

  it('is undefined without a close match', () => {
    expect(matchQuantizeType('q5_K_M', supported)).toBeUndefined();
    expect(matchQuantizeType('q8_0', ['q4_K_M'])).toBeUndefined();
  });
});

describe('isMlxRunnerFailure', () => {
  it('detects models the MLX runner refuses to load', () => {
    expect(isMlxRunnerFailure('Error: 500 Internal Server Error: mlx runner failed: Error: parse tokenizer: unsupported pretokenizer "Digits" (exit: exit status 1)')).toBe(true);
  });

  it('ignores other errors', () => {
    expect(isMlxRunnerFailure('Error: model requires more system memory (12.0 GiB) than is available (8.0 GiB)')).toBe(false);
    expect(isMlxRunnerFailure('')).toBe(false);
  });
});

describe('ollamaBaseUrl', () => {
  it('defaults to the local server', () => {
    expect(ollamaBaseUrl()).toBe('http://127.0.0.1:11434');
    expect(ollamaBaseUrl('')).toBe('http://127.0.0.1:11434');
  });

  it('reads OLLAMA_HOST like the ollama CLI', () => {
    expect(ollamaBaseUrl('0.0.0.0:11434')).toBe('http://127.0.0.1:11434');
    expect(ollamaBaseUrl('0.0.0.0')).toBe('http://127.0.0.1:11434');
    expect(ollamaBaseUrl('box')).toBe('http://box:11434');
    expect(ollamaBaseUrl('http://box:8080')).toBe('http://box:8080');
    expect(ollamaBaseUrl('https://ollama.example.com/')).toBe('https://ollama.example.com');
  });
});
