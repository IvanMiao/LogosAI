import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const backend = join(import.meta.dirname, '../../backend');
const template = JSON.parse(readFileSync(join(backend, 'wrangler.jsonc'), 'utf8'));
const database = template.d1_databases[0];

function required(env, key, pattern, localValue) {
  const value = env[key];
  if (!value || !pattern.test(value) || value === localValue) {
    throw new Error(`Missing or invalid ${key}`);
  }
  return value;
}

export function productionOrigin(value) {
  const url = URL.parse(value);
  if (!url || url.protocol !== 'https:' || url.origin !== value || !url.hostname.includes('.')
      || url.hostname.endsWith('.localhost') || url.hostname.startsWith('127.')) {
    throw new Error('Missing or invalid PRODUCTION_ORIGIN');
  }
  return value;
}

function productionDatabase(env) {
  const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
  return {
    ...database,
    database_name: required(env, 'D1_DATABASE_NAME', /^[\w-]+$/, database.database_name),
    database_id: required(env, 'D1_DATABASE_ID', uuid, database.database_id),
  };
}

function save(directory, filename, config) {
  writeFileSync(join(directory, filename), JSON.stringify(config), { mode: 0o600 });
}

export function writeProductionConfig(env, directory = backend) {
  const origin = productionOrigin(env.PRODUCTION_ORIGIN);
  const name = required(env, 'WORKER_NAME', /^[a-z0-9][a-z0-9-]*$/, template.name);
  const config = {
    ...template,
    name,
    vars: { ...template.vars, BETTER_AUTH_URL: origin, TRUSTED_ORIGINS: origin },
    d1_databases: [productionDatabase(env)],
  };
  save(directory, 'wrangler.production.json', config);
  save(directory, 'readiness.production.json', {
    name: 'readiness-check',
    compatibility_date: template.compatibility_date,
    services: [{ binding: 'PRODUCTION', service: name, remote: true }],
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  writeProductionConfig(process.env);
}
