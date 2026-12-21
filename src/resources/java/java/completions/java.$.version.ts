// The Java feature releases (8, 11, 17, 21, ...), newest first, from Eclipse Adoptium's API
export default async function loadJavaVersions(): Promise<string[]> {
  const response = await fetch('https://api.adoptium.net/v3/info/available_releases')
  if (!response.ok) {
    throw new Error(`Unable to load Java releases: ${response.status} ${await response.text()}`)
  }

  const { available_releases: releases } = await response.json() as { available_releases: number[] }
  return [...releases].sort((a, b) => b - a).map(String)
}
