/** A Poetry setting name as `poetry config --list` shows it: virtualenvs.in-project, installer.max-workers */
export const CONFIG_KEY_REGEX = /^[a-z][\da-z-]*(?:\.[\da-z][\w-]*)+$/;

/** Settings that hold passwords or tokens. They belong in the keyring, not in a public config file */
export const SECRET_KEY_PREFIXES = ['http-basic.', 'pypi-token.'];

/** A plugin's name on PyPI, optionally with a version spec: poetry-plugin-export, poetry-plugin-shell>=1.0 */
export const PLUGIN_REGEX = /^[A-Za-z\d][\w.-]*(?:[<=>!~]=?[\w.*,<=>!~-]+)?$/;

export type ConfigValue = boolean | number | string;

/** PyPI treats -, _ and . the same and ignores case (PEP 503) */
export function normalizeName(name: string): string {
  return name.trim().toLowerCase().replaceAll(/[-_.]+/g, '-');
}

/** The name without its version spec: "poetry-plugin-shell>=1.0" → "poetry-plugin-shell" */
export function pluginName(plugin: string): string {
  return normalizeName(plugin.split(/[<=>!~]/)[0]);
}

/**
 * Reads the value `poetry config <key>` prints. Poetry prints true / false / null and numbers bare, and text without
 * quotes, so the desired value's type decides how text is read back: "4" stays text when the config asked for text.
 * Returns undefined when the setting isn't set (null).
 */
export function parseConfigValue(output: string, desired: ConfigValue | undefined): ConfigValue | undefined {
  const raw = output.trim().split(/\r?\n/).at(-1)?.trim() ?? '';
  if (raw === '' || raw === 'null') {
    return undefined;
  }

  if (typeof desired === 'string') {
    return raw;
  }

  if (raw === 'true') return true;
  if (raw === 'false') return false;
  if (/^-?\d+(?:\.\d+)?$/.test(raw)) return Number(raw);
  return raw;
}

/**
 * The plugins in `poetry self show plugins`: each starts with "  - <name> (<version>)", followed by more indented
 * lines with what it provides and its dependencies.
 */
export function parsePlugins(output: string): string[] {
  const plugins: string[] = [];
  for (const line of output.split(/\r?\n/)) {
    const match = line.match(/^ {2}- ([A-Za-z\d][\w.-]*) \(/);
    if (match) {
      plugins.push(normalizeName(match[1]));
    }
  }

  return plugins;
}

/** Whether `pipx list --short` ("poetry 2.5.3" per line) has Poetry */
export function isInstalledWithPipx(pipxListShort: string): boolean {
  return pipxListShort
    .split(/\r?\n/)
    .some((line) => normalizeName(line.trim().split(/\s+/)[0] ?? '') === 'poetry');
}

/** The keys whose value changed or that are new, and the keys that were taken out */
export function diffConfig(
  newValue: Record<string, ConfigValue>,
  previousValue: Record<string, ConfigValue>,
): { changed: Record<string, ConfigValue>; removed: string[] } {
  const changed = Object.fromEntries(
    Object.entries(newValue).filter(([key, value]) => String(previousValue[key]) !== String(value) || !(key in previousValue)),
  );
  const removed = Object.keys(previousValue).filter((key) => !(key in newValue));
  return { changed, removed };
}
