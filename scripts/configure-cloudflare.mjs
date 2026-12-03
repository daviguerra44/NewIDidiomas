import { readFileSync, writeFileSync } from 'node:fs';

const [mode = '--local'] = process.argv.slice(2);
if (!['--local', '--remote'].includes(mode)) throw new Error('Use --local ou --remote.');

const build = new URL('../dist/server/wrangler.json', import.meta.url);
const config = JSON.parse(readFileSync(build, 'utf8'));
const database = config.d1_databases?.find(resource => resource.binding === 'DB');
const bucket = config.r2_buckets?.find(resource => resource.binding === 'BUCKET');
if (!database || !bucket) throw new Error('O build precisa conter os bindings DB e BUCKET.');

database.migrations_dir = '../../drizzle';
if (mode === '--remote') {
  const { CF_WORKER_NAME, CF_D1_NAME, CF_D1_ID, CF_R2_NAME } = process.env;
  const name = /^[a-z0-9][a-z0-9-]{1,62}$/;
  const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  if (![CF_WORKER_NAME, CF_D1_NAME, CF_R2_NAME].every(value => value && name.test(value)) ||
      !CF_D1_ID || !uuid.test(CF_D1_ID) || CF_D1_ID === database.database_id) {
    throw new Error('Informe CF_WORKER_NAME, CF_D1_NAME, CF_D1_ID e CF_R2_NAME do ambiente de destino.');
  }
  config.name = CF_WORKER_NAME;
  database.database_name = CF_D1_NAME;
  database.database_id = CF_D1_ID;
  bucket.bucket_name = CF_R2_NAME;
}

const generated = new URL(mode === '--remote' ? 'wrangler.deploy.json' : 'wrangler.local.json', build);
writeFileSync(generated, JSON.stringify(config, null, 2) + '\n');
console.log('Configuração gerada em dist/server/' + generated.pathname.split('/').pop());
