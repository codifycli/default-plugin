export interface MachineSettings {
  cpus?: number;
  /** MiB */
  memory?: number;
  /** GiB */
  diskSize?: number;
  rootful?: boolean;
}

export interface MachineState extends MachineSettings {
  running: boolean;
}

export const MACHINE_KEYS = ['cpus', 'memory', 'diskSize', 'rootful'] as const;

/**
 * The default machine in the output of podman machine inspect (a JSON array), or null when there is none. Podman 4
 * and 5 both put the sizes under Resources (Memory in MiB, DiskSize in GiB).
 */
export function parseMachineInspect(output: string): MachineState | null {
  const start = output.indexOf('[');
  if (start === -1) return null;

  let machines: unknown;
  try {
    machines = JSON.parse(output.slice(start));
  } catch {
    return null;
  }

  if (!Array.isArray(machines) || machines.length === 0) return null;
  const machine = machines[0] as Record<string, any>;
  const resources = (machine.Resources ?? {}) as Record<string, unknown>;

  return {
    running: String(machine.State ?? '').toLowerCase() === 'running',
    cpus: toNumber(resources.CPUs),
    memory: toNumber(resources.Memory),
    diskSize: toNumber(resources.DiskSize),
    rootful: typeof machine.Rootful === 'boolean' ? machine.Rootful : undefined,
  };
}

/** Flags for podman machine init and podman machine set, for the settings that are given */
export function machineFlags(settings: MachineSettings): string[] {
  const flags: string[] = [];
  if (settings.cpus !== undefined) flags.push(`--cpus ${Math.trunc(settings.cpus)}`);
  if (settings.memory !== undefined) flags.push(`--memory ${Math.trunc(settings.memory)}`);
  if (settings.diskSize !== undefined) flags.push(`--disk-size ${Math.trunc(settings.diskSize)}`);
  if (settings.rootful !== undefined) flags.push(`--rootful=${settings.rootful}`);
  return flags;
}

export function initCommand(settings: MachineSettings): string {
  // --now starts the machine right after it's created
  return ['podman machine init --now', ...machineFlags(settings)].join(' ');
}

/** The settings that differ from the machine, as podman machine set flags would change them */
export function changedSettings(desired: MachineSettings, current: MachineSettings): MachineSettings {
  const changed: MachineSettings = {};
  for (const key of MACHINE_KEYS) {
    if (desired[key] !== undefined && desired[key] !== current[key]) {
      (changed as Record<string, unknown>)[key] = desired[key];
    }
  }

  return changed;
}

function toNumber(value: unknown): number | undefined {
  const number = Number(value);
  return value === undefined || value === null || Number.isNaN(number) ? undefined : number;
}
