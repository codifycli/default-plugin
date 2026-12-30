import { byPopularity } from '../../utils/completions.js';

/** Tool ids and groups for tools.allow and tools.deny, from OpenClaw's docs (docs/tools/index.md). */
export const OPENCLAW_TOOLS = byPopularity([
  'group:fs', 'group:runtime', 'group:web', 'group:sessions', 'group:memory', 'group:messaging', 'group:ui',
  'group:automation', 'group:nodes', 'group:media', 'group:agents', 'group:plugins', 'group:github', 'group:openclaw', 'exec', 'process',
  'terminal', 'code_execution', 'read', 'write', 'edit', 'apply_patch', 'web_search', 'x_search', 'web_fetch', 'browser',
  'message', 'automations', 'cron', 'gateway', 'nodes', 'subagents', 'sessions_*', 'agents_list', 'session_status',
  'ask_user', 'secrets', 'screen', 'theme', 'plugins', 'view_image', 'image_generate', 'music_generate',
  'video_generate', 'tts',
]);
