import { psQuote } from '@codifycli/plugin-core';
import path from 'node:path';

/**
 * Fonts installed for one user (Windows 10 1809 and later): the files go into `%LOCALAPPDATA%\Microsoft\Windows\Fonts`
 * and each one is registered under `HKCU\Software\Microsoft\Windows NT\CurrentVersion\Fonts`, which Windows reads when
 * the user signs in. Like on macOS, every font shares the folder.
 */
export function windowsFontDirectory(localAppData: string): string {
  return path.win32.join(localAppData, 'Microsoft', 'Windows', 'Fonts');
}

/** Where Codify keeps the list of files it installed for each font */
export function windowsRecordsDirectory(localAppData: string): string {
  return path.win32.join(localAppData, 'Codify', 'nerd-fonts');
}

export const FONTS_REGISTRY_KEY = String.raw`HKCU:\Software\Microsoft\Windows NT\CurrentVersion\Fonts`;

/**
 * The registry value of a font file. Windows names them after the font with the format in parentheses; only the data
 * (the file's path) matters to Windows, so the file's name stands in for the font's.
 */
export function fontRegistryName(file: string): string {
  const name = path.win32.basename(file).replace(/\.(?:otf|ttf)$/i, '');
  return `${name} (${/\.otf$/i.test(file) ? 'OpenType' : 'TrueType'})`;
}

export interface RegisteredFont {
  name: string;
  path: string;
}

export function registryEntries(files: string[]): RegisteredFont[] {
  return files.map((file) => ({ name: fontRegistryName(file), path: file }));
}

/**
 * gdi32's AddFontResource / RemoveFontResource make a font usable (or not) right away in this session, and
 * WM_FONTCHANGE tells open apps that the list changed. Without them the fonts only show up after signing in again.
 */
const FONT_API = String.raw`Add-Type -Namespace CodifyFonts -Name Native -MemberDefinition '
[DllImport("gdi32.dll", CharSet = CharSet.Unicode)] public static extern int AddFontResource(string file);
[DllImport("gdi32.dll", CharSet = CharSet.Unicode)] public static extern int RemoveFontResource(string file);
[DllImport("user32.dll")] public static extern IntPtr SendMessageTimeout(IntPtr hWnd, uint msg, IntPtr wParam, IntPtr lParam, uint flags, uint timeout, out IntPtr result);
'`;

const BROADCAST_FONT_CHANGE = String.raw`$codifyResult = [IntPtr]::Zero
[void][CodifyFonts.Native]::SendMessageTimeout([IntPtr]0xffff, 0x1D, [IntPtr]::Zero, [IntPtr]::Zero, 2, 1000, [ref]$codifyResult)`;

/**
 * Registers the fonts listed in a JSON file (`[{ name, path }]`, see registryEntries). A list of a hundred files
 * doesn't fit in a PowerShell command line, so it is read from a file.
 */
export function registerFontsScript(listFile: string): string {
  return [
    FONT_API,
    `$codifyKey = ${psQuote(FONTS_REGISTRY_KEY)}`,
    'if (-not (Test-Path -LiteralPath $codifyKey)) { New-Item -Path $codifyKey -Force | Out-Null }',
    `foreach ($codifyFont in (Get-Content -LiteralPath ${psQuote(listFile)} -Raw -Encoding UTF8 | ConvertFrom-Json)) {`,
    '  New-ItemProperty -LiteralPath $codifyKey -Name $codifyFont.name -PropertyType String -Value $codifyFont.path -Force | Out-Null',
    '  [void][CodifyFonts.Native]::AddFontResource($codifyFont.path)',
    '}',
    BROADCAST_FONT_CHANGE,
  ].join('\n');
}

/**
 * Unregisters the fonts listed in a JSON file, before their files are deleted. A font added more than once in this
 * session has to be removed as many times.
 */
export function unregisterFontsScript(listFile: string): string {
  return [
    FONT_API,
    `$codifyKey = ${psQuote(FONTS_REGISTRY_KEY)}`,
    `foreach ($codifyFont in (Get-Content -LiteralPath ${psQuote(listFile)} -Raw -Encoding UTF8 | ConvertFrom-Json)) {`,
    '  for ($codifyTry = 0; $codifyTry -lt 10 -and [CodifyFonts.Native]::RemoveFontResource($codifyFont.path); $codifyTry++) {}',
    '  Remove-ItemProperty -LiteralPath $codifyKey -Name $codifyFont.name -ErrorAction SilentlyContinue',
    '}',
    BROADCAST_FONT_CHANGE,
  ].join('\n');
}

/** Expands a zip archive with PowerShell (Windows has no unzip) */
export function expandArchiveCommand(archive: string, destination: string): string {
  return `Expand-Archive -LiteralPath ${psQuote(archive)} -DestinationPath ${psQuote(destination)} -Force`;
}
