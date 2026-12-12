/**
 * The object without its null values. Import, refresh and destroy call refresh() with null for every parameter the
 * user didn't give (see `refreshInput` in plugin-core), so `x !== undefined` checks don't skip them.
 */
export function withoutNulls<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== null)) as T;
}
