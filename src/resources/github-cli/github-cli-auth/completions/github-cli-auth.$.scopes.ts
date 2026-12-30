import { byPopularity } from '../../../../utils/completions.js';

// The scopes gh's own commands ask for, then the rest of GitHub's OAuth scopes
export default byPopularity([
  'admin:public_key', 'workflow', 'write:packages', 'read:packages', 'delete:packages', 'project', 'read:project',
  'delete_repo', 'admin:ssh_signing_key', 'admin:org', 'write:org', 'read:org', 'codespace', 'user', 'read:user',
  'user:email', 'notifications', 'admin:repo_hook', 'write:repo_hook', 'read:repo_hook', 'admin:org_hook',
  'admin:gpg_key', 'write:gpg_key', 'read:gpg_key', 'write:public_key', 'read:public_key', 'write:discussion',
  'read:discussion', 'gist', 'repo', 'repo:status', 'public_repo', 'security_events', 'read:audit_log', 'copilot',
  'manage_billing:copilot',
]);
