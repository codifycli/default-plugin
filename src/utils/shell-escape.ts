/**
 * Validation for values written into shell startup files (.zshrc, .bashrc, etc.) inside double quotes.
 *
 * Plain characters and simple variable references ($NAME or ${NAME}) are allowed so values like `$HOME/.bun` keep
 * working. Command substitution `$(...)`, backticks, any other `$` expansion (e.g. `$((...))`, zsh `${(e)VAR}`,
 * bash `${VAR@P}`), double quotes, backslashes and new lines are rejected.
 *
 * Mirrors `isSafeDoubleQuotedShellValue` from @codifycli/plugin-core >= 1.2.12. Switch to that export once the
 * plugin-core dependency is bumped.
 *
 * The braces are escaped so the same source can be used as a JSON schema `pattern` (ajv compiles patterns with the
 * unicode flag, where a bare `{` is a syntax error).
 */
// eslint-disable-next-line unicorn/better-regex
export const SAFE_DOUBLE_QUOTED_VALUE_REGEX = /^(?:[^\n\r"$\\`]|\$[A-Z_a-z]\w*|\$\{[A-Z_a-z]\w*\})*$/;

export const UNSAFE_SHELL_VALUE_MESSAGE = 'may only contain plain characters and simple variable references ($NAME or ${NAME}). Command substitution, backticks, quotes, backslashes and new lines are not allowed';

export function isSafeDoubleQuotedShellValue(value: string): boolean {
  return SAFE_DOUBLE_QUOTED_VALUE_REGEX.test(value);
}

export function assertSafeDoubleQuotedShellValue(value: string, description: string): void {
  if (!isSafeDoubleQuotedShellValue(value)) {
    throw new Error(`Unsafe ${description} ${JSON.stringify(value)}: values written to shell startup files ${UNSAFE_SHELL_VALUE_MESSAGE}.`);
  }
}

// Alias names must not contain whitespace or shell metacharacters. Same rule as the alias resource schema.
export const SAFE_ALIAS_NAME_REGEX = /^[^\s/\\$`=|&;()<>'"]+$/;

// Escapes single quotes for embedding inside a single-quoted shell string (POSIX ' -> '\'')
export function escapeSingleQuoted(value: string): string {
  return value.replaceAll("'", String.raw`'\''`);
}

// Reverses escapeSingleQuoted when parsing alias output that the shell echoes back
export function unescapeSingleQuoted(value: string): string {
  return value.replaceAll(String.raw`'\''`, "'");
}

/**
 * Quotes a value as one shell argument ('it'\''s'), so the shell never reads anything in it as syntax: no `$(...)`,
 * backticks, `;`, globbing or word splitting. Use it for every value that comes from a config, a template variable or
 * the system when building a command for $.spawn / $.spawnSafe / codifySpawn.
 *
 * Single quotes also stop `~` and `$HOME` from expanding: expand paths in code first (untildify from plugin-core).
 */
export function shellArg(value: number | string): string {
  return `'${escapeSingleQuoted(String(value))}'`;
}

/** shellArg for a list of values, joined with spaces */
export function shellArgs(values: Array<number | string>): string {
  return values.map((v) => shellArg(v)).join(' ');
}

/** Paths that can be written unquoted into a shell startup file: no spaces, quotes or shell syntax. */
export const SAFE_UNQUOTED_PATH_REGEX = /^[\w./~+@%,:=-]+$/;

export function assertSafeUnquotedPath(value: string, description: string): void {
  if (!SAFE_UNQUOTED_PATH_REGEX.test(value)) {
    throw new Error(`Unsupported ${description} ${JSON.stringify(value)}: it is written into your shell startup file, so it may only contain letters, digits and . / ~ + @ % , : = _ -`);
  }
}
