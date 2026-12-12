import { createAuthForDatabase } from './auth';

const schemaDatabase = {
  prepare: () => ({
    bind() {
      return this;
    },
    all() {
      return Promise.resolve({ results: [], meta: { changes: 0 } });
    },
  }),
  batch() {
    return Promise.resolve([]);
  },
  exec() {
    return Promise.resolve({ count: 0, duration: 0 });
  },
} as unknown as D1Database;

export const auth = createAuthForDatabase(schemaDatabase, {
  BETTER_AUTH_URL: 'https://logosai.example',
  BETTER_AUTH_SECRET: 'schema-generation-only-secret-value',
  CREDENTIALS_ENCRYPTION_KEY: 'schema-generation-only',
  TRUSTED_ORIGINS: 'https://logosai.example',
});
