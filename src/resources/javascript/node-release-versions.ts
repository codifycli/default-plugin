/**
 * Every Node.js release from nodejs.org plus its partial versions (22, 22.11, 22.11.0), for version completions.
 */
export async function loadNodeReleaseVersions(): Promise<string[]> {
  const response = await fetch('https://nodejs.org/dist/index.json')
  if (!response.ok) {
    throw new Error(`Unable to load Node.js versions: ${response.status} ${await response.text()}`)
  }

  const nodeVersions = await response.json() as Array<{ version: string }>

  const result = new Set<string>()
  // Skip prereleases (v27.0.0-alpha.0): nvm / fnm keywords and partial matching only resolve to stable releases
  for (const nodeVersion of nodeVersions.filter((v) => !v.version.includes('-'))) {
    const versionParts = nodeVersion.version.substring(1).split('.')

    for (let i = 0; i < versionParts.length; i++) {
      result.add(versionParts.slice(0, i + 1).join('.'))
    }
  }

  return [...result]
}

/** The releases `latest` and `lts` point to now, from nodejs.org (the newest stable release, the newest LTS one) */
export async function loadNodeKeywordReleases(): Promise<{ latest?: string; lts?: string }> {
  const response = await fetch('https://nodejs.org/dist/index.json', { signal: AbortSignal.timeout(10_000) })
  if (!response.ok) {
    throw new Error(`Unable to load Node.js versions: ${response.status}`)
  }

  return nodeKeywordReleases(await response.json() as Array<{ lts: false | string; version: string }>)
}

/** nodejs.org lists the newest release first */
export function nodeKeywordReleases(index: Array<{ lts: false | string; version: string }>): { latest?: string; lts?: string } {
  const stable = index.filter((v) => !v.version.includes('-'))
  return {
    latest: stable[0]?.version.replace(/^v/, ''),
    lts: stable.find((v) => v.lts !== false)?.version.replace(/^v/, ''),
  }
}
