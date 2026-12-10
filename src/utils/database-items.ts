import { isDeepStrictEqual } from 'node:util';

/**
 * Helpers for parameters holding a list of objects read from a server (the databases and users of postgres, mysql and
 * mariadb).
 *
 * The framework compares each item with deep equality, so an item read from the server is returned with only the
 * fields the matching desired item declares: `{ name: 'app' }` in the config matches a database whatever its owner,
 * `{ name: 'app', owner: 'kevin' }` also checks the owner. Items that aren't in the config (import, destroy) keep every
 * field the reader gives.
 */

/** The values of `current` for the fields that `desired` declares */
export function pickDeclared<T extends object>(current: T, desired: T, fields: Array<keyof T>): T {
  const result: Partial<T> = {};
  for (const key of fields) {
    if (desired[key] !== undefined) {
      result[key] = current[key];
    }
  }

  return result as T;
}

export function withoutUndefined<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T;
}

export interface ItemDiff<T> {
  create: T[];
  remove: T[];
  update: Array<{ current: T; desired: T }>;
}

/** What to create, change and remove to go from `current` to `desired` */
export function diffItems<T extends object>(desired: T[], current: T[], same: (a: T, b: T) => boolean): ItemDiff<T> {
  const create: T[] = [];
  const update: Array<{ current: T; desired: T }> = [];

  for (const d of desired) {
    const c = current.find((item) => same(d, item));
    if (!c) {
      create.push(d);
    } else if (!isDeepStrictEqual(withoutUndefined(d), withoutUndefined(c))) {
      update.push({ current: c, desired: d });
    }
  }

  const remove = current.filter((c) => !desired.some((d) => same(d, c)));
  return { create, remove, update };
}
