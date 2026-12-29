import { byPopularity } from '../../../../utils/completions.js';

export default byPopularity([
  'pgdata:/var/lib/postgresql/data', 'redis-data:/data', 'mysql-data:/var/lib/mysql', 'mongo-data:/data/db',
  'es-data:/usr/share/elasticsearch/data', '/var/run/docker.sock:/var/run/docker.sock', 'ollama:/root/.ollama',
  'minio-data:/data', 'grafana-data:/var/lib/grafana',
]);
