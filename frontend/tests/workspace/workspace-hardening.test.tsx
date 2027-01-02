import { MemoryRouter } from 'react-router-dom';
import '@testing-library/jest-dom/vitest';
import { describe, expect, it, beforeEach, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readStoredAnchors, writeStoredAnchors } from '@/features/anchors';
import { writeStoredArtifacts } from '@/features/artifacts';
import { WorkspacePage } from '@/pages/workspace';
import { CloseReadingSplitLayout } from '@/pages/workspace/components/CloseReadingSplitLayout';
import {
  DEFAULT_CLOSE_READING_SOURCE_WIDTH,
  writeStoredCloseReadingSourceWidth,
  writeStoredDocument,
} from '@/features/reading/reading-storage';
import { readingViewKey } from '@/pages/workspace/reading-view-storage';

const workspaceDocument = {
  id: 'document-1',
  title: 'Workspace document',
  text: 'A calm reading surface.',
  sourceType: 'paste' as const,
  createdAt: '2026-07-13T00:00:00.000Z',
  updatedAt: '2026-07-13T00:00:00.000Z',
};
const TEST_USER_ID = 'test-user';
const scrollIntoViewMock = vi.fn();

function writeCloseReadingArtifacts() {
  const anchor = {
    id: 'document-anchor',
    documentId: workspaceDocument.id,
    scope: 'document' as const,
    quote: '',
    quoteHash: 'paragraph-hash',
    startOffset: 0,
    endOffset: workspaceDocument.text.length,
    createdAt: '2026-07-13T00:00:00.000Z',
  };
  const latestArtifact = {
    id: 'close-reading-latest',
    documentId: workspaceDocument.id,
    anchorId: anchor.id,
    type: 'close_read' as const,
    title: 'Latest reading',
    content: 'Latest close reading content.',
    status: 'complete' as const,
    createdAt: '2026-07-13T02:00:00.000Z',
    updatedAt: '2026-07-13T02:00:00.000Z',
  };
  const earlierArtifact = {
    ...latestArtifact,
    id: 'close-reading-earlier',
    title: 'Earlier reading',
    content: 'Earlier close reading content.',
    createdAt: '2026-07-13T01:00:00.000Z',
    updatedAt: '2026-07-13T01:00:00.000Z',
  };

  writeStoredAnchors({
    anchorsById: { [anchor.id]: anchor },
    activeAnchorId: anchor.id,
  }, TEST_USER_ID);
  writeStoredArtifacts({
    artifactsByAnchorId: { [anchor.id]: [latestArtifact, earlierArtifact] },
    tasksByRequestId: {},
  }, TEST_USER_ID);
}

function renderWorkspace() {
  return render(
    <MemoryRouter>
      <WorkspacePage userId={TEST_USER_ID} hasApiKey={false} model="gemini-2.5-flash" />
    </MemoryRouter>,
  );
}

describe('workspace hardening', () => {
  beforeEach(() => {
    localStorage.clear();
    window.innerWidth = 1280;
    scrollIntoViewMock.mockClear();
    Object.defineProperty(Element.prototype, 'scrollIntoView', {
      configurable: true,
      value: scrollIntoViewMock,
    });
  });

  it('shows only the import surface and API key guidance before a document is open', () => {
    renderWorkspace();

    expect(screen.getByRole('region', { name: 'Start with a text' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Reading surface' })).not.toBeInTheDocument();
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
    const banner = screen.getByRole('status', { name: 'Gemini API key missing' });
    expect(within(banner).getByRole('link', { name: 'Open Settings' }))
      .toHaveAttribute('href', '/app/settings');
    expect(screen.getByRole('button', { name: /API key missing/i }))
      .toHaveTextContent('Add API key');
  });

  it('keeps pasted text available when browser storage fails', async () => {
    const user = userEvent.setup();
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Storage unavailable', 'QuotaExceededError');
    });
    renderWorkspace();

    const pasteEditor = screen.getByPlaceholderText('Paste source text here...');
    await user.type(pasteEditor, 'Text that must not be lost.');
    await user.click(screen.getByRole('button', { name: 'Start reading' }));

    expect(screen.getByRole('alert')).toHaveTextContent('This change could not be saved');
    expect(pasteEditor).toHaveValue('Text that must not be lost.');
    expect(screen.queryByRole('region', { name: 'Reading surface' })).not.toBeInTheDocument();
    setItemSpy.mockRestore();
  });

  it.each(['unsupported', 'empty', 'unreadable'] as const)('keeps import drafts and shows %s file errors before reading', async (failure) => {
    const user = userEvent.setup({ applyAccept: false });
    renderWorkspace();
    await user.type(screen.getByRole('textbox', { name: 'Source text' }), 'Keep this passage.');
    await user.type(screen.getByRole('textbox', { name: /Session title/ }), 'Keep this title');
    const file = new File(['content'], failure === 'unsupported' ? 'chapter.docx' : 'chapter.txt');
    Object.defineProperty(file, 'text', { value: failure === 'unreadable'
      ? () => Promise.reject(new Error('Read failed'))
      : () => Promise.resolve('') });
    await user.upload(screen.getByLabelText('Open text file'), file);
    expect(await screen.findByRole('alert')).toHaveTextContent(/Choose another file|Try opening it again/);
    expect(screen.getByRole('textbox', { name: 'Source text' })).toHaveValue('Keep this passage.');
    expect(screen.getByRole('textbox', { name: /Session title/ })).toHaveValue('Keep this title');
    expect(screen.queryByRole('region', { name: 'Reading surface' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Start reading' }));
    expect(await screen.findByRole('region', { name: 'Reading surface' })).toHaveTextContent('Keep this passage.');
  });

  it('ignores a slow file after the reader selects another file', async () => {
    const user = userEvent.setup();
    renderWorkspace();
    let finish!: (value: string) => void;
    const slow = new File([], 'slow.txt');
    const fast = new File([], 'fast.md');
    Object.defineProperty(slow, 'text', { value: () => new Promise<string>(resolve => { finish = resolve; }) });
    Object.defineProperty(fast, 'text', { value: async () => 'Second file' });
    const input = screen.getByLabelText('Open text file');
    await user.upload(input, slow);
    await user.upload(input, fast);
    await act(async () => finish('First file'));
    expect(screen.getByRole('region', { name: 'Reading surface' })).toHaveTextContent('Second file');
  });

  it('opens a supported file directly from the visible paste form', async () => {
    const user = userEvent.setup();
    renderWorkspace();
    expect(screen.getByRole('textbox', { name: 'Source text' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Start reading' })).toBeDisabled();
    const file = new File(['Read this file.'], 'chapter.md', { type: 'text/markdown' });
    Object.defineProperty(file, 'text', { value: () => Promise.resolve('Read this file.') });
    await user.upload(screen.getByLabelText('Open text file'), file);
    expect(await screen.findByRole('region', { name: 'Reading surface' })).toHaveTextContent('Read this file.');
  });

  it('dismisses selection actions when the user clicks elsewhere', async () => {
    const user = userEvent.setup();
    writeStoredDocument(workspaceDocument, TEST_USER_ID);
    renderWorkspace();
    const sourceParagraph = screen.getByText(workspaceDocument.text);
    const selectionRange = {
      commonAncestorContainer: sourceParagraph.firstChild,
      startContainer: sourceParagraph.firstChild,
      startOffset: 2,
      endContainer: sourceParagraph.firstChild,
      endOffset: 14,
      getBoundingClientRect: () => ({ left: 120, top: 180 }),
    };
    vi.spyOn(window, 'getSelection').mockReturnValue({
      rangeCount: 1,
      getRangeAt: () => selectionRange,
      toString: () => 'calm reading',
    } as unknown as Selection);

    fireEvent.mouseUp(sourceParagraph);
    expect(screen.getAllByRole('toolbar', { name: 'Selection actions' })).toHaveLength(2);

    await user.click(screen.getByRole('button', { name: 'History' }));
    expect(screen.queryAllByRole('toolbar', { name: 'Selection actions' })).toHaveLength(0);

    await user.click(screen.getByRole('button', { name: 'Show source only' }));
    const restoredSourceParagraph = screen.getByText(workspaceDocument.text);
    vi.spyOn(window, 'getSelection').mockReturnValue({
      rangeCount: 1,
      getRangeAt: () => ({
        ...selectionRange,
        commonAncestorContainer: restoredSourceParagraph.firstChild,
        startContainer: restoredSourceParagraph.firstChild,
        endContainer: restoredSourceParagraph.firstChild,
      }),
      toString: () => 'calm reading',
    } as unknown as Selection);
    fireEvent.mouseUp(restoredSourceParagraph);
    expect(screen.getAllByRole('toolbar', { name: 'Selection actions' })).toHaveLength(2);
    await user.keyboard('{Escape}');
    expect(screen.queryAllByRole('toolbar', { name: 'Selection actions' })).toHaveLength(0);
  });

  it('keeps Close Reading open until a selection action is confirmed', async () => {
    const user = userEvent.setup();
    writeStoredDocument(workspaceDocument, TEST_USER_ID);
    writeCloseReadingArtifacts();
    renderWorkspace();
    expect(screen.getByText('Latest close reading content.')).toBeInTheDocument();

    const sourceParagraph = screen.getByText(workspaceDocument.text);
    const selectionRange = {
      commonAncestorContainer: sourceParagraph.firstChild,
      startContainer: sourceParagraph.firstChild,
      startOffset: 2,
      endContainer: sourceParagraph.firstChild,
      endOffset: 14,
      getBoundingClientRect: () => ({ left: 120, top: 180 }),
    };
    vi.spyOn(window, 'getSelection').mockReturnValue({
      rangeCount: 1,
      getRangeAt: () => selectionRange,
      toString: () => 'calm reading',
    } as unknown as Selection);

    fireEvent.mouseUp(sourceParagraph);

    expect(screen.getByText('Latest close reading content.')).toBeInTheDocument();
    expect(Object.keys(readStoredAnchors(TEST_USER_ID).anchorsById)).toEqual([
      'document-anchor',
    ]);

    await user.click(screen.getAllByRole('button', { name: 'Explain' })[0]);
    await waitFor(() => expect(Object.keys(readStoredAnchors(TEST_USER_ID).anchorsById))
      .toHaveLength(2));
  });

  it('resizes the Close Reading split with the keyboard and remembers the ratio', () => {
    window.innerWidth = 1280;
    writeStoredDocument(workspaceDocument, TEST_USER_ID);
    writeCloseReadingArtifacts();
    renderWorkspace();

    const separator = screen.getByRole('separator', {
      name: 'Resize source and Close Reading panes',
    });

    expect(separator).toHaveAttribute('aria-valuenow', String(DEFAULT_CLOSE_READING_SOURCE_WIDTH));
    fireEvent.keyDown(separator, { key: 'ArrowRight' });
    expect(separator).toHaveAttribute('aria-valuenow', '44');
    const snapshot = JSON.parse(localStorage.getItem(readingViewKey(TEST_USER_ID, workspaceDocument.id))!);
    expect(snapshot.values.sourceWidth).toBe(44);

    fireEvent.keyDown(separator, { key: 'Home' });
    expect(separator).toHaveAttribute('aria-valuenow', '32');
  });

  it('restores the saved split ratio when the active document changes', async () => {
    writeStoredCloseReadingSourceWidth(48, 'document-a');
    writeStoredCloseReadingSourceWidth(60, 'document-b');
    const { rerender } = render(
      <CloseReadingSplitLayout
        storageScope="document-a"
        readingSurface={<div>Source A</div>}
        analysisPane={<div>Analysis A</div>}
      />,
    );

    expect(screen.getByRole('separator')).toHaveAttribute('aria-valuenow', '48');
    rerender(
      <CloseReadingSplitLayout
        storageScope="document-b"
        readingSurface={<div>Source B</div>}
        analysisPane={<div>Analysis B</div>}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole('separator')).toHaveAttribute('aria-valuenow', '60');
    });
  });

  it('copies Close Reading output without repeating raw source metadata', async () => {
    const user = userEvent.setup();
    window.innerWidth = 1280;
    writeStoredDocument(workspaceDocument, TEST_USER_ID);
    writeCloseReadingArtifacts();
    renderWorkspace();

    const closeReadingPane = screen.getByRole('complementary', { name: 'Close Reading' });
    expect(within(closeReadingPane).getByText('Document')).toBeInTheDocument();
    expect(within(closeReadingPane).queryByText(workspaceDocument.text)).not.toBeInTheDocument();
    expect(within(closeReadingPane).queryByText('Latest reading')).not.toBeInTheDocument();
    expect(within(closeReadingPane).queryByText('complete')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Copy Close Reading' }));
    expect(screen.getByRole('button', { name: 'Close Reading copied' })).toBeInTheDocument();
  });

  it('defaults narrow screens to source-only and opens Close Reading full-screen', async () => {
    const user = userEvent.setup();
    window.innerWidth = 390;
    writeStoredDocument(workspaceDocument, TEST_USER_ID);
    writeCloseReadingArtifacts();
    renderWorkspace();

    expect(screen.getByRole('button', { name: 'Show source only' }))
      .toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Show analysis only' }));

    expect(screen.getByRole('complementary', { name: 'Close Reading' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Reading surface' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Back to source' }));
    expect(screen.getByRole('region', { name: 'Reading surface' })).toBeInTheDocument();
  });
});
