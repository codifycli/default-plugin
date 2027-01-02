import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { supabaseBinDir, versionFromTagUrl } from './supabase-utils.js';

describe('versionFromTagUrl', () => {
  it('reads the version from the tag page', () => {
    expect(versionFromTagUrl('https://github.com/supabase/cli/releases/tag/v2.98.0')).toBe('2.98.0');
    expect(versionFromTagUrl('https://github.com/supabase/cli/releases/tag/2.1.3')).toBe('2.1.3');
  });

  it('returns null when GitHub sent something else', () => {
    expect(versionFromTagUrl(null)).toBeNull();
    expect(versionFromTagUrl(undefined)).toBeNull();
    expect(versionFromTagUrl('https://github.com/supabase/cli/releases')).toBeNull();
    expect(versionFromTagUrl('https://github.com/supabase/cli/releases/tag/v2.98.0; rm -rf ~')).toBeNull();
  });
});

describe('supabaseBinDir', () => {
  it('is ~/.supabase/bin unless SUPABASE_INSTALL_DIR moves it', () => {
    expect(supabaseBinDir('/home/ada', {})).toBe(path.join('/home/ada', '.supabase', 'bin'));
    expect(supabaseBinDir('/home/ada', { SUPABASE_INSTALL_DIR: '/opt/supabase' })).toBe('/opt/supabase');
  });
});
