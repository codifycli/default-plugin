import { CreatePlan, DestroyPlan, ExampleConfig, getPty, Resource, ResourceSettings, SpawnStatus, z } from '@codifycli/plugin-core';
import { RefreshContext } from '@codifycli/plugin-core/src/resource/resource.js';
import { OS, ResourceCategory, StringIndexedObject } from '@codifycli/schemas';

export const schema = z.object({
  condition: z.string().optional().describe('Command that checks whether the action is needed, run during the plan. Exit code 0 means the work is already done and the action is skipped; any other exit code runs it. Write it as a check of the end state: command -v mytool exits 0 once mytool is installed.'),
  action: z.string().describe('Shell command to run.'),
  cwd: z.string().optional().describe('Directory to run the command in.'),
  requiresRoot: z.boolean().optional().describe('Run the command as root. Codify asks for your password; don\'t put sudo in the command.'),
  requiresStdin: z.boolean().optional().describe('Connect the command to your terminal so it can ask for input, such as prompts or passwords.'),
})
  .describe('Runs a shell command as part of an apply (Windows PowerShell 5.1 on Windows), optionally only when a condition command says it\'s needed. On macOS, a command that needs git, make or a compiler should depend on an xcode-tools resource.');


export type ActionConfig = z.infer<typeof schema>;

const defaultConfig: Partial<ActionConfig> = {
  action: '<Replace me here!>',
}

const exampleConditional: ExampleConfig = {
  title: 'Run a script only when a condition is met',
  description: 'Execute a setup command only when the target directory does not already exist, making the action idempotent. The condition checks for the desired end-state: exit 0 = already done (skip), non-zero = not done (run). Here, "[ -d ~/.config/myapp ]" exits 0 when the directory exists (skip), and non-zero when it is missing (run the mkdir action).',
  configs: [{
    type: 'action',
    condition: '[ -d ~/.config/myapp ]',
    action: 'mkdir -p ~/.config/myapp && cp /etc/myapp/defaults.conf ~/.config/myapp/config.conf',
  }]
}

const exampleCwd: ExampleConfig = {
  title: 'Run a project setup script in a specific directory',
  description: 'Run a post-clone initialisation script from within a project directory after dependencies are installed.',
  configs: [{
    type: 'action',
    action: 'make bootstrap',
    cwd: '~/projects/myapp',
  }]
}

export class ActionResource extends Resource<ActionConfig> {

  getSettings(): ResourceSettings<ActionConfig> {
    return {
      id: 'action',
      operatingSystems: [OS.Darwin, OS.Linux, OS.Windows],
      schema,
      parameterSettings: {
        cwd: { type: 'directory' },
      },
      allowMultiple: true,
      import: {
        disabled: true,
      },
      registry: {
        category: ResourceCategory.PROJECTS_SCRIPTS,
        keywords: ['script', 'command', 'custom'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleConditional,
          example2: exampleCwd,
        },
      },
    }
  }
  
  async refresh(parameters: Partial<ActionConfig>, context: RefreshContext<ActionConfig>): Promise<Partial<ActionConfig> | Partial<ActionConfig>[] | null> {
    const $ = getPty();

    // Always run if condition doesn't exist
    if (!parameters.condition) {
      return context.commandType === 'validationPlan' ? parameters : null;
    }
    
    const { condition, action, cwd, requiresRoot, requiresStdin } = parameters;
    const { status } = await $.spawnSafe(condition, { cwd: cwd ?? undefined });

    return status === SpawnStatus.ERROR
      ? null
      : {
        ...(condition ? { condition } : undefined),
        ...(action ? { action } : undefined),
        ...(cwd ? { cwd } : undefined),
        ...(requiresRoot != null ? { requiresRoot } : undefined),
        ...(requiresStdin != null ? { requiresStdin } : undefined),
      };
  }

  async create(plan: CreatePlan<ActionConfig>): Promise<void> {
    const $ = getPty();
    const { action, cwd, requiresRoot, requiresStdin } = plan.desiredConfig;
    await $.spawn(action, {
      cwd: cwd ?? undefined,
      interactive: true,
      stdin: requiresStdin ?? false,
      requiresRoot: requiresRoot ?? false,
    });
  }
  
  async destroy(_plan: DestroyPlan<ActionConfig>): Promise<void> {}
}
