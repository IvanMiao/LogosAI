import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import { pathToFileURL } from 'node:url';

function migrateLegacyConfig(directory, path) {
  const legacy = join(directory, '.dev.vars');
  if (!existsSync(legacy)) return;
  if (existsSync(path)) {
    throw new Error('Merge backend/.dev.vars into backend/.env and remove .dev.vars before continuing.');
  }
  writeFileSync(path, readFileSync(legacy), { flag: 'wx', mode: 0o600 });
  unlinkSync(legacy);
}

export function setupLocal(directory) {
  const path = join(directory, '.env');
  migrateLegacyConfig(directory, path);
  if (!existsSync(path)) {
    if (existsSync(join(directory, '.wrangler/state/v3/d1'))) {
      throw new Error('Local D1 already exists. Restore backend/.env with its original encryption key.');
    }
    const template = readFileSync(path + '.example', 'utf8');
    const config = template
      .replace(/^BETTER_AUTH_SECRET=.*$/m, () => 'BETTER_AUTH_SECRET=' + randomBytes(48).toString('base64'))
      .replace(/^CREDENTIALS_ENCRYPTION_KEY=.*$/m, () => 'CREDENTIALS_ENCRYPTION_KEY=' + randomBytes(32).toString('base64'));
    writeFileSync(path, config, { flag: 'wx', mode: 0o600 });
  }

  const vars = parseEnv(readFileSync(path, 'utf8'));
  if (!vars.BETTER_AUTH_SECRET || vars.BETTER_AUTH_SECRET.length < 32 ||
      Buffer.from(vars.CREDENTIALS_ENCRYPTION_KEY ?? '', 'base64').length !== 32) {
    throw new Error('Check the auth secret and encryption key in backend/.env. See docs/ops.md.');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  setupLocal('backend');
}
