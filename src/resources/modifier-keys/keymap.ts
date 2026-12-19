/**
 * Pure helpers for modifier-keys: what each remap means on macOS (hidutil key mappings) and on Linux (XKB options),
 * and reading them back. No system calls, so they are unit tested.
 */

/**
 * Keys have a Mac name and a PC name: Command is the Super (Windows) key, Option is Alt. Both names can be used on
 * both systems. Internally everything uses the Mac names (canonical).
 */
const PC_TO_MAC: Record<string, string> = { alt: 'option', super: 'command' };
const MAC_TO_PC: Record<string, string> = { command: 'super', option: 'alt' };

export const CAPS_LOCK_TARGETS = ['control', 'escape', 'command', 'super', 'backspace'] as const;
export type CapsLockTarget = typeof CAPS_LOCK_TARGETS[number];

const CANONICAL_SWAPS = ['command-control', 'option-command', 'option-control', 'capsLock-control', 'capsLock-escape'] as const;
type CanonicalSwap = typeof CANONICAL_SWAPS[number];
type CanonicalCapsLock = Exclude<CapsLockTarget, 'super'>;
const CANONICAL_CAPS_LOCK: CanonicalCapsLock[] = ['control', 'escape', 'command', 'backspace'];

/** The same swaps with the PC names of the keys, for Linux (and PC keyboards on a Mac) */
const PC_SWAPS = ['super-control', 'alt-super', 'alt-control'] as const;

export const SWAPS = [...CANONICAL_SWAPS, ...PC_SWAPS] as const;
export type Swap = typeof SWAPS[number];

export interface Remaps {
  capsLock?: CapsLockTarget;
  swap?: Swap[];
}

const canonicalKey = (key: string) => PC_TO_MAC[key] ?? key;

/** The two keys a swap trades, by their Mac names */
export function swapKeys(swap: Swap): [string, string] {
  return swap.split('-').map(canonicalKey) as [string, string];
}

function canonicalSwap(swap: Swap): CanonicalSwap {
  const [a, b] = swapKeys(swap);
  return (CANONICAL_SWAPS as readonly string[]).includes(`${a}-${b}`)
    ? `${a}-${b}` as CanonicalSwap
    : `${b}-${a}` as CanonicalSwap;
}

function canonicalCapsLock(target: CapsLockTarget): CanonicalCapsLock {
  return canonicalKey(target) as CanonicalCapsLock;
}

/** The PC name of a swap (super-control), or the swap itself when it has none (capsLock-escape) */
function pcSwap(swap: CanonicalSwap): Swap {
  return PC_SWAPS.find((pc) => canonicalSwap(pc) === swap) ?? swap;
}

/**
 * Names the remaps read from the system the way the config does, so `super-control` in the config matches the
 * `command-control` read back. Remaps the config doesn't mention get the PC names on Linux and the Mac names on macOS.
 */
export function nameLike(remaps: Remaps, desired: Partial<Remaps>, pcNames: boolean): Remaps {
  const result: Remaps = {};
  if (remaps.capsLock) {
    const canonical = canonicalCapsLock(remaps.capsLock);
    result.capsLock = desired.capsLock && canonicalCapsLock(desired.capsLock) === canonical
      ? desired.capsLock
      : (pcNames ? (MAC_TO_PC[canonical] ?? canonical) : canonical) as CapsLockTarget;
  }

  if (remaps.swap && remaps.swap.length > 0) {
    result.swap = remaps.swap.map((swap) => {
      const canonical = canonicalSwap(swap);
      return desired.swap?.find((d) => canonicalSwap(d) === canonical) ?? (pcNames ? pcSwap(canonical) : canonical);
    });
  }

  return result;
}

/**
 * A key can only be remapped once: two swaps can't share a key, and Caps Lock can't be both remapped and swapped.
 * Returns why the remaps conflict, or null.
 */
export function findConflict(remaps: Remaps): null | string {
  const used = new Map<string, string>();
  if (remaps.capsLock) {
    used.set('capsLock', `capsLock: "${remaps.capsLock}"`);
  }

  for (const swap of remaps.swap ?? []) {
    for (const key of swapKeys(swap)) {
      const other = used.get(key);
      if (other) {
        return `"${swap}" and ${other} remap the same key (${MAC_TO_PC[key] ? `${key} / ${MAC_TO_PC[key]}` : key}). A key can only be remapped once.`;
      }

      used.set(key, `"${swap}"`);
    }
  }

  return null;
}

/**
 * The remaps to apply: the parameters in the config replace the current ones, the others are kept. A kept remap that
 * conflicts with a declared one is dropped (the config wins).
 */
export function mergeRemaps(current: Remaps, desired: Partial<Remaps>): Remaps {
  // A parameter the plan removes is null ("swap": [] is planned as a removal), and means "none"
  const declaredCaps = desired.capsLock !== undefined;
  const declaredSwap = desired.swap !== undefined;
  const swapsCapsLock = (s: Swap) => swapKeys(s).includes('capsLock');

  let capsLock = declaredCaps ? desired.capsLock ?? undefined : current.capsLock;
  let swap = declaredSwap ? [...(desired.swap ?? [])] : [...(current.swap ?? [])];

  if (declaredSwap && !declaredCaps && swap.some(swapsCapsLock)) {
    capsLock = undefined;
  }

  if (declaredCaps && !declaredSwap) {
    swap = swap.filter((s) => !swapsCapsLock(s));
  }

  const result: Remaps = {};
  if (capsLock) result.capsLock = capsLock;
  if (swap.length > 0) result.swap = swap;
  return result;
}

export function isEmpty(remaps: Remaps): boolean {
  return !remaps.capsLock && (remaps.swap ?? []).length === 0;
}

// ---- macOS: hidutil UserKeyMapping ----

/** Keyboard usage page (0x07) codes, as hidutil wants them: 0x700000000 | usage. Apple TN2450. */
export const HID = {
  capsLock: 0x7_0000_0039,
  escape: 0x7_0000_0029,
  backspace: 0x7_0000_002A,
  leftControl: 0x7_0000_00E0,
  leftOption: 0x7_0000_00E2,
  leftCommand: 0x7_0000_00E3,
  rightControl: 0x7_0000_00E4,
  rightOption: 0x7_0000_00E6,
  rightCommand: 0x7_0000_00E7,
} as const;

export interface HidMapping {
  src: number;
  dst: number;
}

const CAPS_LOCK_HID: Record<CanonicalCapsLock, number> = {
  backspace: HID.backspace,
  command: HID.leftCommand,
  control: HID.leftControl,
  escape: HID.escape,
};

/** Each swap as pairs of keys that trade places (left and right side for the modifiers). */
const SWAP_HID: Record<CanonicalSwap, Array<[number, number]>> = {
  'capsLock-control': [[HID.capsLock, HID.leftControl]],
  'capsLock-escape': [[HID.capsLock, HID.escape]],
  'command-control': [[HID.leftCommand, HID.leftControl], [HID.rightCommand, HID.rightControl]],
  'option-command': [[HID.leftOption, HID.leftCommand], [HID.rightOption, HID.rightCommand]],
  'option-control': [[HID.leftOption, HID.leftControl], [HID.rightOption, HID.rightControl]],
};

export function toHidMappings(remaps: Remaps): HidMapping[] {
  const mappings: HidMapping[] = [];
  if (remaps.capsLock) {
    mappings.push({ dst: CAPS_LOCK_HID[canonicalCapsLock(remaps.capsLock)], src: HID.capsLock });
  }

  for (const swap of remaps.swap ?? []) {
    for (const [a, b] of SWAP_HID[canonicalSwap(swap)]) {
      mappings.push({ dst: b, src: a }, { dst: a, src: b });
    }
  }

  return mappings;
}

/** Reads remaps back from mappings. Mappings that aren't a known remap are ignored. */
export function fromHidMappings(mappings: HidMapping[]): Remaps {
  const has = (src: number, dst: number) => mappings.some((m) => m.src === src && m.dst === dst);
  const result: Remaps = {};

  const swap = CANONICAL_SWAPS.filter((s) => SWAP_HID[s].every(([a, b]) => has(a, b) && has(b, a)));
  if (swap.length > 0) result.swap = [...swap];

  if (!swap.some((s) => s.startsWith('capsLock'))) {
    const target = CANONICAL_CAPS_LOCK.find((t) => has(HID.capsLock, CAPS_LOCK_HID[t]));
    if (target) result.capsLock = target;
  }

  return result;
}

const hex = (n: number) => `0x${n.toString(16).toUpperCase()}`;

/** The argument of `hidutil property --set`. hidutil reads hex numbers, the format Apple documents. */
export function hidutilJson(mappings: HidMapping[]): string {
  const items = mappings.map((m) => `{"HIDKeyboardModifierMappingSrc":${hex(m.src)},"HIDKeyboardModifierMappingDst":${hex(m.dst)}}`);
  return `{"UserKeyMapping":[${items.join(',')}]}`;
}

export function parseHidutilJson(json: string): HidMapping[] {
  const mappings: HidMapping[] = [];
  const pattern = /"HIDKeyboardModifierMappingSrc"\s*:\s*(0x[\da-f]+|\d+)\s*,\s*"HIDKeyboardModifierMappingDst"\s*:\s*(0x[\da-f]+|\d+)/gi;
  for (const match of json.matchAll(pattern)) {
    mappings.push({ dst: Number(match[2]), src: Number(match[1]) });
  }

  return mappings;
}

export const LAUNCH_AGENT_LABEL = 'com.codifycli.modifier-keys';

/** A LaunchAgent that sets the mappings again at every login (hidutil mappings are lost on restart). */
export function launchAgentPlist(mappings: HidMapping[]): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${LAUNCH_AGENT_LABEL}</string>
  <key>ProgramArguments</key>
  <array>
    <string>/usr/bin/hidutil</string>
    <string>property</string>
    <string>--set</string>
    <string>${hidutilJson(mappings)}</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
</dict>
</plist>
`;
}

export function parseLaunchAgent(plist: string): HidMapping[] {
  const json = plist.match(/<string>(\{"UserKeyMapping".*?\})<\/string>/s);
  return json ? parseHidutilJson(json[1]) : [];
}

// ---- Linux: XKB options ----

const CAPS_LOCK_XKB: Record<CanonicalCapsLock, string> = {
  backspace: 'caps:backspace',
  command: 'caps:super',
  control: 'ctrl:nocaps',
  escape: 'caps:escape',
};

/** On Linux Command is the Super (Windows) key and Option is Alt. */
const SWAP_XKB: Record<CanonicalSwap, string[]> = {
  'capsLock-control': ['ctrl:swapcaps'],
  'capsLock-escape': ['caps:swapescape'],
  'command-control': ['ctrl:swap_lwin_lctl', 'ctrl:swap_rwin_rctl'],
  'option-command': ['altwin:swap_alt_win'],
  'option-control': ['ctrl:swap_lalt_lctl', 'ctrl:swap_ralt_rctl'],
};

/** Every XKB option this resource manages. Other options (compose key, layout switching) are left alone. */
export const MANAGED_XKB_OPTIONS = new Set([...Object.values(CAPS_LOCK_XKB), ...Object.values(SWAP_XKB).flat()]);

export function toXkbOptions(remaps: Remaps): string[] {
  return [
    ...(remaps.capsLock ? [CAPS_LOCK_XKB[canonicalCapsLock(remaps.capsLock)]] : []),
    ...(remaps.swap ?? []).flatMap((s) => SWAP_XKB[canonicalSwap(s)]),
  ];
}

export function fromXkbOptions(options: string[]): Remaps {
  const result: Remaps = {};
  const swap = CANONICAL_SWAPS.filter((s) => SWAP_XKB[s].every((o) => options.includes(o)));
  if (swap.length > 0) result.swap = [...swap];

  const target = CANONICAL_CAPS_LOCK.find((t) => options.includes(CAPS_LOCK_XKB[t]));
  if (target && !swap.some((s) => s.startsWith('capsLock'))) result.capsLock = target;

  return result;
}

/** The user's options without the ones this resource manages, followed by the remaps. */
export function replaceXkbOptions(existing: string[], remaps: Remaps): string[] {
  const kept = existing.filter((o) => !MANAGED_XKB_OPTIONS.has(o));
  return [...new Set([...kept, ...toXkbOptions(remaps)])];
}

/** Parses `gsettings get org.gnome.desktop.input-sources xkb-options`: @as [] or ['ctrl:nocaps', 'compose:ralt']. */
export function parseGsettingsStringArray(raw: string): string[] {
  return [...raw.matchAll(/'((?:[^'\\]|\\.)*)'/g)].map((m) => m[1]);
}

/** The value argument of `gsettings set` for a list of XKB options, quoted for the shell. */
export function formatGsettingsStringArray(values: string[]): string {
  if (values.length === 0) return '"@as []"';
  // XKB option names are letters, digits, ':' and '_', but escape anyway
  const items = values.map((v) => `'${v.replaceAll(/[^\w:.-]/g, '')}'`);
  return `"[${items.join(', ')}]"`;
}

/** kxkbrc's Options value: comma separated. */
export function parseKxkbOptions(raw: string): string[] {
  return raw.split(',').map((o) => o.trim()).filter(Boolean);
}

export type LinuxKeyboardBackend = 'gnome' | 'kde';

/** Which desktop's keyboard settings to use, from XDG_CURRENT_DESKTOP. */
export function linuxBackendFor(xdgCurrentDesktop: string | undefined): LinuxKeyboardBackend | null {
  const names = (xdgCurrentDesktop ?? '').split(':').map((n) => n.trim().toLowerCase());
  if (names.includes('kde')) return 'kde';
  if (names.some((n) => ['gnome', 'gnome-classic', 'gnome-flashback', 'ubuntu', 'unity', 'pop', 'zorin'].includes(n))) {
    return 'gnome';
  }

  return null;
}
