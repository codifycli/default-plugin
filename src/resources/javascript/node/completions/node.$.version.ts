import { loadNodeReleaseVersions } from '../../node-release-versions.js'

export default async function loadNodeVersions(): Promise<string[]> {
  // Keywords the node resource understands, then every release and its partial versions
  return ['lts', 'latest', ...await loadNodeReleaseVersions()]
}
