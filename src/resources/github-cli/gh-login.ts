import { getPty, Utils } from '@codifycli/plugin-core';

/**
 * ` --skip-ssh-key` when the installed gh supports it. With the ssh protocol `gh auth login` offers to generate
 * ~/.ssh/id_ed25519 and upload it, but keys are managed by the ssh-key and github-cli-ssh-key resources (a key made
 * here makes ssh-key ask to overwrite it). Older gh versions, like the one in Ubuntu 22.04's apt, don't have the flag
 * and fail with "unknown flag: --skip-ssh-key".
 */
export async function skipSshKeyFlag(): Promise<string> {
  const { data } = await getPty().spawnSafe('gh auth login --help', { interactive: true });
  if (data.includes('--skip-ssh-key')) {
    return ' --skip-ssh-key';
  }

  Utils.log('This version of gh can\'t skip its SSH key step. If it offers to upload an SSH key, choose "Skip": Codify manages keys with the ssh-key and github-cli-ssh-key resources.');
  return '';
}
