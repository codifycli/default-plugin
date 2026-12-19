/**
 * Pure helpers for the service that keeps Open WebUI running: a launchd agent on macOS and a systemd user service on
 * Linux. The resource writes these files and reads the port back from them.
 */

export const DEFAULT_PORT = 8080;
export const LAUNCH_AGENT_LABEL = 'com.codifycli.open-webui';
export const SYSTEMD_UNIT_NAME = 'open-webui.service';
export const OLLAMA_URL = 'http://127.0.0.1:11434';

export interface ServiceOptions {
  /** Absolute path of the open-webui command */
  bin: string;
  port: number;
  /** Where Open WebUI keeps its database, users and uploads */
  dataDir: string;
  logFile: string;
}

/** The command line: only reachable from this machine. */
export function serveArgs(options: Pick<ServiceOptions, 'bin' | 'port'>): string[] {
  return [options.bin, 'serve', '--host', '127.0.0.1', '--port', String(options.port)];
}

export function serviceEnvironment(options: Pick<ServiceOptions, 'dataDir'>): Record<string, string> {
  return {
    DATA_DIR: options.dataDir,
    OLLAMA_BASE_URL: OLLAMA_URL,
  };
}

/*
 * Both service files run Open WebUI in its data folder: `open-webui serve` writes its secret key
 * (.webui_secret_key) to the working directory, and launchd starts agents in `/`, which is read only on macOS.
 */
export function buildLaunchAgentPlist(options: ServiceOptions): string {
  const args = serveArgs(options).map((arg) => `    <string>${escapeXml(arg)}</string>`).join('\n');
  const env = Object.entries(serviceEnvironment(options))
    .map(([key, value]) => `    <key>${key}</key>\n    <string>${escapeXml(value)}</string>`)
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${LAUNCH_AGENT_LABEL}</string>
  <key>ProgramArguments</key>
  <array>
${args}
  </array>
  <key>EnvironmentVariables</key>
  <dict>
${env}
  </dict>
  <key>WorkingDirectory</key>
  <string>${escapeXml(options.dataDir)}</string>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <true/>
  <key>StandardOutPath</key>
  <string>${escapeXml(options.logFile)}</string>
  <key>StandardErrorPath</key>
  <string>${escapeXml(options.logFile)}</string>
</dict>
</plist>
`;
}

export function buildSystemdUnit(options: ServiceOptions): string {
  const env = Object.entries(serviceEnvironment(options))
    .map(([key, value]) => `Environment="${key}=${value}"`)
    .join('\n');

  return `[Unit]
Description=Open WebUI (managed by Codify)
After=network-online.target

[Service]
ExecStart=${serveArgs(options).join(' ')}
WorkingDirectory=${options.dataDir}
${env}
Restart=on-failure
StandardOutput=append:${options.logFile}
StandardError=append:${options.logFile}

[Install]
WantedBy=default.target
`;
}

/** The port in a service file written by this resource. */
export function parsePort(serviceFile: string): number | undefined {
  const match = serviceFile.match(/--port(?:<\/string>\s*<string>|\s+)(\d+)/);
  return match ? Number.parseInt(match[1], 10) : undefined;
}

function escapeXml(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}
