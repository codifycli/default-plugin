import { ExampleConfig } from '@codifycli/plugin-core';

export const exampleHuggingfaceFinetune: ExampleConfig = {
  title: 'Run a Hugging Face fine-tune with Ollama',
  description: 'Install the hf CLI, sign in to Hugging Face for private repos, and import a fine-tune into Ollama under a short name.',
  configs: [
    { type: 'huggingface-cli' },
    { type: 'huggingface-cli-auth' },
    {
      type: 'ollama',
      huggingfaceModels: [{
        repo: 'your-username/your-finetune',
        name: 'my-finetune',
        systemPrompt: 'You are a helpful support assistant for our product.',
        contextLength: 8192,
      }],
    },
  ],
};
