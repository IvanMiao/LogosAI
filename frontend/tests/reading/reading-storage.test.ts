import { describe, expect, it, beforeEach } from 'vitest';
import type { WorkspaceDocument } from '@/features/reading';
import {
  DEFAULT_ANALYSIS_LANGUAGE,
  DEFAULT_CLOSE_READING_SOURCE_WIDTH,
  DEFAULT_READER_PREFERENCES,
  MAX_CLOSE_READING_SOURCE_WIDTH,
  MIN_CLOSE_READING_SOURCE_WIDTH,
  createEmptyDocumentLibrary,
  getActiveDocument,
  readStoredAnalysisLanguage,
  readStoredCloseReadingSourceWidth,
  readStoredDocument,
  readStoredDocumentLibrary,
  readStoredReaderPreferences,
  writeStoredAnalysisLanguage,
  writeStoredCloseReadingSourceWidth,
  writeStoredDocument,
  writeStoredDocumentLibrary,
  writeStoredReaderPreferences,
} from '@/features/reading/reading-storage';

const document: WorkspaceDocument = {
  id: 'document-test',
  title: 'Test document',
  text: 'First paragraph.\n\nSecond paragraph.',
  sourceType: 'paste',
  createdAt: '2026-06-30T00:00:00.000Z',
  updatedAt: '2026-06-30T00:00:00.000Z',
};

describe('reading storage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('persists multiple documents and restores the selected document', () => {
    const secondDocument = {
      ...document,
      id: 'document-second',
      title: 'Second document',
    };
    writeStoredDocumentLibrary({
      activeDocumentId: secondDocument.id,
      documentsById: {
        [document.id]: document,
        [secondDocument.id]: secondDocument,
      },
    });

    const library = readStoredDocumentLibrary();

    expect(Object.keys(library.documentsById)).toHaveLength(2);
    expect(getActiveDocument(library)).toEqual(secondDocument);
  });

  it('restores the active document and migrates it into the document library', () => {
    writeStoredDocument(document);

    expect(readStoredDocument()).toEqual(document);
    expect(readStoredDocumentLibrary()).toEqual({
      activeDocumentId: document.id,
      documentsById: { [document.id]: document },
    });
    expect(localStorage.getItem('logosai.workspace.document:v1')).toBeNull();
    expect(localStorage.getItem('logosai.workspace.documentLibrary:v2')).not.toBeNull();
  });

  it('falls back to an empty library for invalid stored data', () => {
    localStorage.setItem('logosai.workspace.documentLibrary:v2', '{"documentsById":[]}');

    expect(readStoredDocumentLibrary()).toEqual(createEmptyDocumentLibrary());
  });

  it('removes the active document when null is written', () => {
    writeStoredDocument(document);
    writeStoredDocument(null);

    expect(readStoredDocument()).toBeNull();
  });

  it('persists reader preferences and falls back to defaults for invalid data', () => {
    const preferences = {
      fontFamily: 'mono' as const,
      closeReadingFontFamily: 'serif' as const,
      fontLinked: false,
      fontSize: 20,
      lineSpacing: 1.9,
      lineWidth: 840,
    };

    writeStoredReaderPreferences(preferences);
    expect(readStoredReaderPreferences()).toEqual(preferences);

    localStorage.setItem('logosai.workspace.readerPreferences:v1', '{"fontSize":"large"}');
    expect(readStoredReaderPreferences()).toEqual(DEFAULT_READER_PREFERENCES);
  });

  it('migrates legacy reader preferences to the new appearance model', () => {
    localStorage.setItem(
      'logosai.workspace.readerPreferences:v1',
      '{"fontFamily":"mono","fontSize":20,"lineSpacing":1.9}',
    );

    expect(readStoredReaderPreferences()).toEqual({
      fontFamily: 'mono',
      closeReadingFontFamily: 'mono',
      fontLinked: false,
      fontSize: 20,
      lineSpacing: 1.9,
      lineWidth: 760,
    });
  });

  it('persists valid analysis languages and falls back to the default for invalid data', () => {
    writeStoredAnalysisLanguage('fr');
    expect(readStoredAnalysisLanguage()).toBe('fr');

    localStorage.setItem('logosai.workspace.analysisLanguage:v1', 'invalid');
    expect(readStoredAnalysisLanguage()).toBe(DEFAULT_ANALYSIS_LANGUAGE);
  });

  it('persists valid Close Reading widths and clamps invalid values to readable limits', () => {
    writeStoredCloseReadingSourceWidth(46);
    expect(readStoredCloseReadingSourceWidth()).toBe(46);

    writeStoredCloseReadingSourceWidth(5);
    expect(readStoredCloseReadingSourceWidth()).toBe(MIN_CLOSE_READING_SOURCE_WIDTH);

    writeStoredCloseReadingSourceWidth(95);
    expect(readStoredCloseReadingSourceWidth()).toBe(MAX_CLOSE_READING_SOURCE_WIDTH);

    localStorage.setItem('logosai.workspace.closeReadingSourceWidth:v2', 'wide');
    expect(readStoredCloseReadingSourceWidth()).toBe(DEFAULT_CLOSE_READING_SOURCE_WIDTH);
  });
});
