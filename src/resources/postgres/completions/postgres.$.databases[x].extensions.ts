import { byPopularity } from '../../../utils/completions.js';

// The extensions people add most, then the rest of the contrib modules that ship with PostgreSQL
export default byPopularity([
  'vector', 'pg_trgm', 'uuid-ossp', 'pgcrypto', 'postgis', 'pg_stat_statements', 'citext', 'hstore', 'unaccent',
  'btree_gin', 'btree_gist', 'ltree', 'fuzzystrmatch', 'intarray', 'cube', 'earthdistance', 'tablefunc',
  'postgres_fdw', 'file_fdw', 'dblink', 'pg_cron', 'timescaledb', 'pg_partman', 'pgrouting', 'hll', 'bloom', 'isn',
  'lo', 'seg', 'xml2', 'dict_int', 'dict_xsyn', 'amcheck', 'pageinspect', 'pg_buffercache', 'pg_freespacemap',
  'pg_prewarm', 'pg_surgery', 'pg_visibility', 'pg_walinspect', 'pgrowlocks', 'pgstattuple', 'sslinfo', 'tcn',
  'tsm_system_rows', 'tsm_system_time', 'postgis_topology', 'postgis_raster', 'plpython3u', 'plperl',
]);
