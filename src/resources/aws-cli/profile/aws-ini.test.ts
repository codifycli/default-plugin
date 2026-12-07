import { describe, expect, it } from 'vitest';

import {
  configProfileHeader,
  profilesUsingSsoSession,
  readSection,
  removeSection,
  setSectionValues,
  ssoSessionHeader,
} from './aws-ini.js';

const config = `# my config
[default]
region = us-east-1

[profile dev]
sso_session = acme
sso_account_id = 111122223333
sso_role_name = Admin

[sso-session acme]
sso_start_url = https://acme.awsapps.com/start
sso_region = us-east-1
`;

describe('aws ini helpers', () => {
  it('builds config headers', () => {
    expect(configProfileHeader('default')).toBe('default');
    expect(configProfileHeader('dev')).toBe('profile dev');
    expect(ssoSessionHeader('acme')).toBe('sso-session acme');
  });

  it('reads a section', () => {
    expect(readSection(config, 'profile dev')).toEqual({
      sso_session: 'acme',
      sso_account_id: '111122223333',
      sso_role_name: 'Admin',
    });
    expect(readSection(config, 'profile missing')).toBeNull();
  });

  it('updates keys in place and appends new ones', () => {
    const result = setSectionValues(config, 'default', { region: 'eu-west-1', output: 'json' });
    expect(readSection(result, 'default')).toEqual({ region: 'eu-west-1', output: 'json' });
    expect(result.startsWith('# my config\n[default]\nregion = eu-west-1\noutput = json\n\n[profile dev]')).toBe(true);
  });

  it('creates a missing section at the end', () => {
    const result = setSectionValues(config, 'profile prod', { region: 'us-west-2' });
    expect(result.endsWith('[profile prod]\nregion = us-west-2\n')).toBe(true);
    expect(setSectionValues('', 'default', {})).toBe('[default]\n');
  });

  it('removes only the given section', () => {
    const result = removeSection(config, 'profile dev');
    expect(readSection(result, 'profile dev')).toBeNull();
    expect(readSection(result, 'default')).toEqual({ region: 'us-east-1' });
    expect(readSection(result, 'sso-session acme')).not.toBeNull();
    expect(result).toContain('# my config');
  });

  it('finds the profiles using an SSO session', () => {
    expect(profilesUsingSsoSession(config, 'acme')).toEqual(['dev']);
    expect(profilesUsingSsoSession(removeSection(config, 'profile dev'), 'acme')).toEqual([]);
  });
});
