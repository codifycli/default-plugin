import { byPopularity } from '../../../../utils/completions.js';

// AWS managed permission sets
export default byPopularity([
  'AdministratorAccess', 'PowerUserAccess', 'ReadOnlyAccess', 'ViewOnlyAccess', 'Billing', 'DatabaseAdministrator',
  'DataScientist', 'NetworkAdministrator', 'SecurityAudit', 'SupportUser', 'SystemAdministrator',
]);
