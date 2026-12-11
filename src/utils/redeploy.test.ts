import { describe, expect, it } from 'vitest';

import { withRedeploy } from './redeploy.js';

describe('withRedeploy', () => {
  const site = { workerName: 'my-site' };

  it('plans a deploy when redeploy is on and the site exists', () => {
    expect(withRedeploy(site, true, 'plan')).toEqual({ workerName: 'my-site', redeploy: false });
  });

  it('counts the deploy as done right after the apply', () => {
    expect(withRedeploy(site, true, 'validationPlan')).toEqual({ workerName: 'my-site', redeploy: true });
  });

  it('changes nothing when redeploy is off, unset, or the site is missing', () => {
    expect(withRedeploy(site, false, 'plan')).toEqual({ workerName: 'my-site', redeploy: false });
    expect(withRedeploy(site, undefined, 'plan')).toEqual(site);
    expect(withRedeploy(null, true, 'plan')).toBeNull();
  });

  it('leaves destroy and import alone', () => {
    expect(withRedeploy(site, true, 'destroy')).toEqual(site);
    expect(withRedeploy(site, true, 'import')).toEqual(site);
  });
});
