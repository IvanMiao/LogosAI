import { analysisLanguages, type AnalysisLanguage, type WorkspacePreferences } from '@logosai/shared/reading';
import { ApiError } from '../http/api-error';
import { WorkspacePreferencesSchema } from './workspace-schema';

const DEFAULT_WORKSPACE_PREFERENCES: WorkspacePreferences = {
  activeDocumentId: null,
  readerPreferences: {
    fontFamily: 'serif',
    closeReadingFontFamily: 'serif',
    fontLinked: true,
    fontSize: 18,
    lineSpacing: 1.75,
    lineWidth: 760,
  },
  analysisLanguage: 'en',
};

const ReaderPreferencesSchema = WorkspacePreferencesSchema.shape.readerPreferences;

interface WorkspacePreferencesRow {
  active_document_id: string | null;
  analysis_language: string;
  reader_preferences: string;
}

function isAnalysisLanguage(value: string): value is AnalysisLanguage {
  return analysisLanguages.some((language) => language === value);
}

function parseReaderPreferences(raw: string): WorkspacePreferences['readerPreferences'] {
  try {
    const parsed = ReaderPreferencesSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : DEFAULT_WORKSPACE_PREFERENCES.readerPreferences;
  } catch {
    return DEFAULT_WORKSPACE_PREFERENCES.readerPreferences;
  }
}

export async function findWorkspacePreferences(
  database: D1Database,
  userId: string,
): Promise<WorkspacePreferences> {
  const row = await database
    .prepare(
      `SELECT active_document_id, analysis_language, reader_preferences
         FROM workspace_preferences
        WHERE user_id = ?`,
    )
    .bind(userId)
    .first<WorkspacePreferencesRow>();

  if (!row) {
    return DEFAULT_WORKSPACE_PREFERENCES;
  }

  return {
    activeDocumentId: row.active_document_id,
    readerPreferences: parseReaderPreferences(row.reader_preferences),
    analysisLanguage: isAnalysisLanguage(row.analysis_language)
      ? row.analysis_language
      : DEFAULT_WORKSPACE_PREFERENCES.analysisLanguage,
  };
}

async function assertActiveSession(
  database: D1Database,
  userId: string,
  sessionId: string | null,
): Promise<void> {
  if (!sessionId) {
    return;
  }

  const session = await database
    .prepare('SELECT id FROM reading_session WHERE id = ? AND user_id = ?')
    .bind(sessionId, userId)
    .first();
  if (!session) {
    throw new ApiError(
      422,
      'INVALID_ACTIVE_SESSION',
      'The active reading session does not exist.',
    );
  }
}

export async function saveWorkspacePreferences(
  database: D1Database,
  userId: string,
  preferences: WorkspacePreferences,
): Promise<void> {
  await assertActiveSession(database, userId, preferences.activeDocumentId);
  const now = Date.now();
  const readerPreferencesJson = JSON.stringify(preferences.readerPreferences);

  await database
    .prepare(
      `INSERT INTO workspace_preferences (
         user_id, active_document_id, analysis_language, reader_preferences,
         created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         active_document_id = excluded.active_document_id,
         analysis_language = excluded.analysis_language,
         reader_preferences = excluded.reader_preferences,
         updated_at = excluded.updated_at`,
    )
    .bind(
      userId,
      preferences.activeDocumentId,
      preferences.analysisLanguage,
      readerPreferencesJson,
      now,
      now,
    )
    .run();
}
