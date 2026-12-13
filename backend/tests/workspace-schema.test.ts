import { describe, expect, it } from 'vitest';
import { WorkspacePreferencesSchema } from '../src/workspace/workspace-schema';

function createPreferences() {
  return {
    activeDocumentId: null,
    readerPreferences: {
      fontFamily: 'serif',
      closeReadingFontFamily: 'sans',
      fontLinked: false,
      fontSize: 18,
      lineSpacing: 1.75,
      lineWidth: 760,
    },
    analysisLanguage: 'en',
  };
}

describe('workspace preferences validation', () => {
  it('accepts the complete reading appearance contract', () => {
    expect(WorkspacePreferencesSchema.safeParse(createPreferences()).success).toBe(true);
  });

  it.each(['fontLinked', 'lineWidth'])('requires %s', (field) => {
    const preferences = createPreferences();
    Reflect.deleteProperty(preferences.readerPreferences, field);

    expect(WorkspacePreferencesSchema.safeParse(preferences).success).toBe(false);
  });
});
