import type { AnalysisModel } from '@logosai/shared/models';

export type { AnalysisModel };

export const credentialProviders = ['gemini'] as const;
export type CredentialProvider = typeof credentialProviders[number];

export interface UserSettings {
  model: AnalysisModel;
  hasApiKey: boolean;
  apiKeyHint: string | null;
  updatedAt: string | null;
}

export interface StoredUserCredential {
  encryptedApiKey: string;
  apiKeyIv: string;
  apiKeyHint: string;
  encryptionKeyVersion?: number;
}

export interface StoredUserSettings {
  userId: string;
  model: AnalysisModel;
  provider: CredentialProvider;
  encryptedApiKey: string | null;
  apiKeyIv: string | null;
  apiKeyHint: string | null;
  encryptionKeyVersion: number | null;
  updatedAt: number;
}
