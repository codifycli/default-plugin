import { githubApiHeaders } from '../../../../utils/github-api-headers.js'

type PyenvPythonVersions = Array<{
  name: string
  path: string
  sha: string
  size: string
}>

export default async function loadPyenvPythonVersions(): Promise<string[]> {
  const response = await fetch('https://api.github.com/repos/pyenv/pyenv/contents/plugins/python-build/share/python-build', {
    method: 'GET',
    headers: githubApiHeaders()
  })
  if (!response.ok) {
    throw new Error(`Unable to load pyenv versions ${await response.text()}`)
  }

  const pyenvVersions = await response.json() as PyenvPythonVersions
  // "latest" is a keyword supported by the pyenv resource, not a real python-build definition.
  return ['latest', ...pyenvVersions.map((v) => v.name)]
}
