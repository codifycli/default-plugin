// The port list behind https://vcpkg.io/en/packages: every library in the vcpkg registry.
export default async function loadVcpkgPorts(): Promise<string[]> {
  const response = await fetch('https://vcpkg.io/output.json');
  if (!response.ok) {
    throw new Error(`Unable to fetch the vcpkg port list: ${response.status}`);
  }

  const data = await response.json() as { Source?: Array<{ Name?: string }> };
  return (data.Source ?? [])
    .map((port) => port.Name)
    .filter((name): name is string => typeof name === 'string')
    .sort();
}
