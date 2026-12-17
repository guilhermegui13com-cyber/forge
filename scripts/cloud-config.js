import { readFileSync, writeFileSync } from 'node:fs';

const { CF_D1_DATABASE_ID: id, CF_D1_DATABASE_NAME: database, CF_R2_BUCKET_NAME: bucket } = process.env;
if (!id || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id) ||
    id === '00000000-0000-4000-8000-000000000001' ||
    !database || !/^[a-z\d][a-z\d_-]{1,62}$/i.test(database) ||
    !bucket || !/^[a-z\d][a-z\d-]{1,61}[a-z\d]$/.test(bucket)) {
  console.error('Configure CF_D1_DATABASE_ID, CF_D1_DATABASE_NAME e CF_R2_BUCKET_NAME com os recursos de produção.');
  process.exit(1);
}

const config = JSON.parse(readFileSync('wrangler.jsonc', 'utf8'));
config.d1_databases[0].database_id = id;
config.d1_databases[0].database_name = database;
config.r2_buckets[0].bucket_name = bucket;
writeFileSync('.wrangler.production.json', JSON.stringify(config, null, 2) + '\n');
