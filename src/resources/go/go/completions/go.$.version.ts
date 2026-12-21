import loadGoenvGoVersions from '../../goenv/completions/goenv.$.goVersions.js'

export default async function loadGoVersions(): Promise<string[]> {
  // The keyword the go resource understands (goenv's list already starts with it), then stable releases
  return (await loadGoenvGoVersions()).filter((v) => v === 'latest' || /^\d+\.\d+(\.\d+)?$/.test(v))
}
