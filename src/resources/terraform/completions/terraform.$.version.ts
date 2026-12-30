import { fetchJson } from '../../../utils/fetch-list.js';

/** Every Terraform release, from HashiCorp's own index. */
export default async function loadTerraformVersions(): Promise<string[]> {
  const { versions } = await fetchJson<{ versions: Record<string, unknown> }>('https://releases.hashicorp.com/terraform/index.json');
  return Object.keys(versions).filter((version) => /^\d+\.\d+\.\d+$/.test(version));
}
