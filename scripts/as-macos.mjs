// Preloaded (node --import) into the plugin process scripts/build.ts asks for the resource definitions, so the metadata
// is the same on any OS: getSettings() reads the platform for `requires` (requiresOnMacOS), macOS only `dependencies`
// (homebrew) and some defaults, and the registry shows them as they are on macOS ("Requires homebrew on macOS").
// Only that process sees it: the bundle in dist/ is built before and is not changed. process.platform stays as it is:
// node-pty loads its native binary for it.
import { syncBuiltinESMExports } from 'node:module';
import os from 'node:os';

os.platform = () => 'darwin';
os.type = () => 'Darwin';
syncBuiltinESMExports();
