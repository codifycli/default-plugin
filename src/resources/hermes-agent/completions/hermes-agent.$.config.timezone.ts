/** The time zones this Node.js knows. */
export default async function loadTimezones(): Promise<string[]> {
  return ['UTC', ...Intl.supportedValuesOf('timeZone')];
}
