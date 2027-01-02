import os from 'node:os';
import path from 'node:path';

/** Supabase's own install script (the Linux instructions of the CLI's README) */
export const INSTALL_SCRIPT_URL = 'https://raw.githubusercontent.com/supabase/cli/main/install';
export const RELEASES_URL = 'https://github.com/supabase/cli/releases';

/** The Homebrew formula from Supabase's tap, which its docs recommend over the core formula (that one can lag) */
export const BREW_FORMULA = 'supabase/tap/supabase';

/** Where the install script puts the CLI (~/.supabase/bin, or SUPABASE_INSTALL_DIR) */
export function supabaseBinDir(home = os.homedir(), env: NodeJS.ProcessEnv = process.env): string {
  return env.SUPABASE_INSTALL_DIR || path.join(home, '.supabase', 'bin');
}

/** 2.98.0 from the tag page GitHub redirects releases/latest to (.../releases/tag/v2.98.0), null for anything else */
export function versionFromTagUrl(location: null | string | undefined): null | string {
  const match = location?.match(/\/releases\/tag\/v?(\d+\.\d+\.\d+[\w.-]*)$/);
  return match ? match[1] : null;
}
