import { defaultModel, modelIds, normalizeModelId } from '@logosai/shared/models';
import { Hono } from 'hono';
import { z } from 'zod';
import type { CloudflareApp, CloudflareBindings } from '../env';
import { ApiError } from '../http/api-error';
import {
  createSecretHint,
  encryptUserSecret,
} from '../security/secret-encryption';
import {
  clearUserApiKey,
  CURRENT_ENCRYPTION_KEY_VERSION,
  findUserSettings,
  saveUserSettings,
} from './account-repository';
import type { StoredUserCredential, UserSettings } from './account-types';

const SettingsInputSchema = z
  .object({
    model: z.preprocess(normalizeModelId, z.enum(modelIds)),
    apiKey: z.string().trim().min(10).max(512).optional(),
  })
  .strict();

function toPublicSettings(
  settings: Awaited<ReturnType<typeof findUserSettings>>,
): UserSettings {
  if (!settings) {
    return {
      model: defaultModel,
      hasApiKey: false,
      apiKeyHint: null,
      updatedAt: null,
    };
  }

  return {
    model: settings.model,
    hasApiKey: Boolean(settings.encryptedApiKey && settings.apiKeyIv),
    apiKeyHint: settings.apiKeyHint,
    updatedAt: new Date(settings.updatedAt).toISOString(),
  };
}

async function credentialForUpdate(
  env: CloudflareBindings,
  userId: string,
  apiKey?: string,
): Promise<StoredUserCredential | undefined> {
  if (!apiKey) {
    return undefined;
  }

  const encrypted = await encryptUserSecret(apiKey, env.CREDENTIALS_ENCRYPTION_KEY, userId);
  return {
    encryptedApiKey: encrypted.ciphertext,
    apiKeyIv: encrypted.iv,
    apiKeyHint: createSecretHint(apiKey),
    encryptionKeyVersion: CURRENT_ENCRYPTION_KEY_VERSION,
  };
}

export const accountRoutes = new Hono<CloudflareApp>();

accountRoutes.get('/settings', async (context) => {
  const user = context.get('user');
  const settings = await findUserSettings(context.env.LOGOSAI_DB, user.id);
  return context.json({ settings: toPublicSettings(settings) });
});

accountRoutes.put('/settings', async (context) => {
  let body: unknown;
  try {
    body = await context.req.json();
  } catch {
    throw new ApiError(422, 'INVALID_JSON', 'Send valid account settings.');
  }

  const parsed = SettingsInputSchema.safeParse(body);
  if (!parsed.success) {
    throw new ApiError(
      422,
      'INVALID_SETTINGS',
      'Enter a valid API key and select a supported model.',
    );
  }

  const user = context.get('user');
  const credential = await credentialForUpdate(context.env, user.id, parsed.data.apiKey);
  await saveUserSettings({
    database: context.env.LOGOSAI_DB,
    userId: user.id,
    model: parsed.data.model,
    credential,
  });

  const saved = await findUserSettings(context.env.LOGOSAI_DB, user.id);
  return context.json({ settings: toPublicSettings(saved) });
});

accountRoutes.delete('/api-key', async (context) => {
  const user = context.get('user');
  await clearUserApiKey(context.env.LOGOSAI_DB, user.id);
  return context.body(null, 204);
});
