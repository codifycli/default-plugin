import loadPyenvPythonVersions from '../../pyenv/completions/pyenv.$.pythonVersions.js'

export default async function loadPythonVersions(): Promise<string[]> {
  // The keyword the python resource understands, then CPython releases (pyenv also lists pypy, anaconda...)
  const releases = (await loadPyenvPythonVersions()).filter((v) => /^\d+\.\d+(\.\d+)?$/.test(v))
  return ['latest', ...releases]
}
