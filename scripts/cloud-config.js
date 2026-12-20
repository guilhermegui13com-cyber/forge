import { readFileSync, writeFileSync } from 'node:fs';

const { CF_D1_DATABASE_ID: id, CF_D1_DATABASE_NAME: database } = process.env;
if (!id || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id) ||
    id === '00000000-0000-4000-8000-000000000001' ||
    !database || !/^[a-z\d][a-z\d_-]{1,62}$/i.test(database)) {
  console.error('Configure CF_D1_DATABASE_ID e CF_D1_DATABASE_NAME com os recursos de produção.');
  process.exit(1);
}

const config = JSON.parse(readFileSync('wrangler.jsonc', 'utf8'));
config.d1_databases[0].database_id = id;
config.d1_databases[0].database_name = database;
writeFileSync('.wrangler.production.json', JSON.stringify(config, null, 2) + '\n');
