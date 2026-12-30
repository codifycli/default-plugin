import loadDeviceTypes from './ios-simulators.$.simulators[x].deviceType.js';

/** The device's own name, the way Xcode names its simulators: com.apple...SimDeviceType.iPhone-17-Pro is "iPhone 17 Pro". */
export default async function loadSimulatorNames(): Promise<string[]> {
  return (await loadDeviceTypes()).map((type) => type.split('.').at(-1)!.replaceAll('-', ' ').trim());
}
