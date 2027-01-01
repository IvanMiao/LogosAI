import { defaultModel, isAnalysisModel, normalizeModelId } from '@logosai/shared/models';
import type {
  AnalysisModel,
  CredentialProvider,
  StoredUserCredential,
  StoredUserSettings,
} from './account-types';

export const DEFAULT_CREDENTIAL_PROVIDER: CredentialProvider = 'gemini';
export const CURRENT_ENCRYPTION_KEY_VERSION = 1;

interface UserSettingsRow {
  user_id: string;
  model: string;
  encrypted_api_key: string | null;
  api_key_iv: string | null;
  api_key_hint: string | null;
  encryption_key_version: number | null;
  updated_at: number;
}

function mapSettingsRow(
  row: UserSettingsRow,
  provider: CredentialProvider,
): StoredUserSettings {
  const model = normalizeModelId(row.model);
  return {
    userId: row.user_id,
    model: typeof model === 'string' && isAnalysisModel(model) ? model : defaultModel,
    provider,
    encryptedApiKey: row.encrypted_api_key,
    apiKeyIv: row.api_key_iv,
    apiKeyHint: row.api_key_hint,
    encryptionKeyVersion: row.encryption_key_version,
    updatedAt: row.updated_at,
  };
}

export async function findUserSettings(
  database: D1Database,
  userId: string,
  provider: CredentialProvider = DEFAULT_CREDENTIAL_PROVIDER,
): Promise<StoredUserSettings | null> {
  const row = await database
    .prepare(
      `SELECT s.user_id,
              s.model,
              c.encrypted_api_key,
              c.api_key_iv,
              c.api_key_hint,
              c.encryption_key_version,
              MAX(s.updated_at, COALESCE(c.updated_at, s.updated_at)) AS updated_at
         FROM user_settings AS s
         LEFT JOIN user_provider_credential AS c
           ON c.user_id = s.user_id AND c.provider = ?
        WHERE s.user_id = ?`,
    )
    .bind(provider, userId)
    .first<UserSettingsRow>();

  return row ? mapSettingsRow(row, provider) : null;
}

function createCredentialUpsertStatement({
  database,
  userId,
  provider,
  credential,
  now,
}: {
  database: D1Database;
  userId: string;
  provider: CredentialProvider;
  credential: StoredUserCredential;
  now: number;
}): D1PreparedStatement {
  return database
    .prepare(
      `INSERT INTO user_provider_credential (
         user_id, provider, encrypted_api_key, api_key_iv, api_key_hint,
         encryption_key_version, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, provider) DO UPDATE SET
         encrypted_api_key = excluded.encrypted_api_key,
         api_key_iv = excluded.api_key_iv,
         api_key_hint = excluded.api_key_hint,
         encryption_key_version = excluded.encryption_key_version,
         updated_at = excluded.updated_at`,
    )
    .bind(
      userId,
      provider,
      credential.encryptedApiKey,
      credential.apiKeyIv,
      credential.apiKeyHint,
      credential.encryptionKeyVersion ?? CURRENT_ENCRYPTION_KEY_VERSION,
      now,
      now,
    );
}

export async function saveUserSettings({
  database,
  userId,
  model,
  provider = DEFAULT_CREDENTIAL_PROVIDER,
  credential,
}: {
  database: D1Database;
  userId: string;
  model: AnalysisModel;
  provider?: CredentialProvider;
  credential?: StoredUserCredential;
}): Promise<void> {
  const now = Date.now();
  const upsertSettings = database
    .prepare(
      `INSERT INTO user_settings (user_id, model, created_at, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         model = excluded.model,
         updated_at = excluded.updated_at`,
    )
    .bind(userId, model, now, now);

  if (!credential) {
    await upsertSettings.run();
    return;
  }

  await database.batch([
    upsertSettings,
    createCredentialUpsertStatement({ database, userId, provider, credential, now }),
  ]);
}

export async function clearUserApiKey(
  database: D1Database,
  userId: string,
  provider: CredentialProvider = DEFAULT_CREDENTIAL_PROVIDER,
): Promise<void> {
  const now = Date.now();
  await database.batch([
    database
      .prepare(
        `DELETE FROM user_provider_credential
          WHERE user_id = ? AND provider = ?`,
      )
      .bind(userId, provider),
    database
      .prepare(
        `UPDATE user_settings
            SET updated_at = ?
          WHERE user_id = ?`,
      )
      .bind(now, userId),
  ]);
}
