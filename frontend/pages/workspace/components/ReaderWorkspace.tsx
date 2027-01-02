import { useMemo, useState, type ReactElement } from 'react';
import { useReaderNavigation } from '../useReaderNavigation';
import { resolveAnchor } from '@/features/anchors';
import { parseCloseReadingBlocks } from '@/features/reading/close-reading-blocks';
import type { TextAnchor } from '@/features/anchors';
import type { Artifact } from '@/features/artifacts';
import type { WorkspaceSessionArtifact } from '../workspace-types';
import { useWorkspaceViewState, type ReaderLayout } from '../useWorkspaceViewState';
import { CloseReadingSplitLayout } from './CloseReadingSplitLayout';
import { HistoryWorkspace } from './HistoryWorkspace';
import { ReaderToolbar } from './ReaderToolbar';
import { ReadingSurface } from './ReadingSurface';
import { ReaderWorkspaceLayout } from './ReaderWorkspaceLayout';
import {
  WorkspaceDeleteDialog,
  type WorkspaceDeletionTarget,
} from './WorkspaceDeleteDialog';
import type { ReaderWorkspaceProps } from './reader-workspace-types';
import { ReaderAnalysisPanel } from './ReaderAnalysisPanel';
import { UnavailableResultNotice } from './UnavailableResultNotice';

/** Source paragraphs that the shown whole-document Close Reading has a block for. */
function getReadingTargets(entry: WorkspaceSessionArtifact | null) {
  const targets = new Map<number, number>();
  if (entry?.anchor.scope !== 'document') return targets;
  for (const block of parseCloseReadingBlocks(entry.artifact.content) ?? []) {
    if (!block.paragraphNumber) continue;
    for (const number of block.sourceNumbers ?? [block.paragraphNumber]) {
      targets.set(number, block.paragraphNumber);
    }
  }
  return targets;
}

function selectCloseReadings(entries: WorkspaceSessionArtifact[], selectedId: string | null) {
  const closeReadingEntries = entries.filter(({ artifact }) => artifact.type === 'close_read');
  const defaultEntry = closeReadingEntries.find(({ anchor }) => anchor.scope === 'document') ?? null;
  const activeCloseReadingEntry = closeReadingEntries.find(
    ({ artifact }) => artifact.id === selectedId,
  ) ?? defaultEntry;
  return { closeReadingEntries, activeCloseReadingEntry };
}

function useReaderDeletion(
  reading: ReaderWorkspaceProps['reading'],
  actions: ReaderWorkspaceProps['actions'],
  navigation: ReturnType<typeof useReaderNavigation>,
  view: ReturnType<typeof useWorkspaceViewState>,
) {
  const [deletionTarget, setDeletionTarget] = useState<WorkspaceDeletionTarget | null>(null);
  const requestDeleteAnchor = (anchor: TextAnchor) => {
    setDeletionTarget({
      kind: 'anchor',
      id: anchor.id,
      label: anchor.quote,
      scope: anchor.scope,
      outputCount: reading.artifactCountByAnchorId[anchor.id] ?? 0,
    });
  };

  const requestDeleteArtifact = (artifact: Artifact) => {
    setDeletionTarget({ kind: 'artifact', id: artifact.id, label: artifact.content || artifact.title });
  };

  const confirmDeletion = () => {
    if (!deletionTarget) return;
    navigation.clearDeletedArtifactAddress(deletionTarget.kind, deletionTarget.id);
    if (deletionTarget.kind === 'anchor') actions.deleteAnchor(deletionTarget.id);
    if (deletionTarget.kind === 'artifact') actions.deleteArtifact(deletionTarget.id);
    const selected = reading.sessionArtifacts.find(({ artifact }) => artifact.id === view.selectedCloseReadingId);
    const removedId = deletionTarget.kind === 'anchor' ? selected?.anchor.id : selected?.artifact.id;
    if (removedId === deletionTarget.id) view.selectCloseReading(null);
    setDeletionTarget(null);
  };

  return {
    target: deletionTarget,
    requestDeleteAnchor,
    requestDeleteArtifact,
    confirm: confirmDeletion,
    cancel: () => setDeletionTarget(null),
  };
}

export function ReaderWorkspace({
  appChrome,
  reading,
  actions,
  isDesktopViewport,
  isSessionsNavigationPinned,
  noteEditorAnchorId,
  onRunSkill,
  onStartNote,
  onRunPendingSelectionSkill,
  onStartPendingSelectionNote,
  onClearActiveAnchor,
  onRetryArtifact,
  onOpenLibrary,
}: ReaderWorkspaceProps): ReactElement {
  const locatedAnchor = useMemo(() => {
    const anchor = reading.activeAnchor;
    if (!anchor) return null;
    const resolved = resolveAnchor(anchor, reading.activeDocument.text);
    return resolved ? { ...anchor, ...resolved } : null;
  }, [reading.activeAnchor, reading.activeDocument.text]);
  const view = useWorkspaceViewState(isDesktopViewport ? 'split' : 'source');
  const navigation = useReaderNavigation({ reading, actions, view, isDesktop: isDesktopViewport });
  const visibleReaderLayout = !isDesktopViewport && view.readerLayout === 'split'
    ? 'source'
    : view.readerLayout;
  const deletion = useReaderDeletion(reading, actions, navigation, view);
  const { closeReadingEntries, activeCloseReadingEntry } = selectCloseReadings(
    reading.sessionArtifacts, view.selectedCloseReadingId,
  );
  const closeReadings = closeReadingEntries.map(({ artifact }) => artifact);
  const targets = getReadingTargets(activeCloseReadingEntry);

  const selectCloseReading = (artifactId?: string) => {
    const entry = artifactId
      ? closeReadingEntries.find(({ artifact }) => artifact.id === artifactId)
      : activeCloseReadingEntry;
    if (entry) {
      navigation.openArtifact(entry.artifact.id, 'analysis', false);
    }
  };

  const analysisLayout = isDesktopViewport ? 'split' : 'analysis';
  const sourceLayout = isDesktopViewport ? 'split' : 'source';
  const origin = visibleReaderLayout === 'split' ? 'analysis' : 'source';
  const readingSurface = (
    <ReadingSurface
      activeDocument={reading.activeDocument}
      preferences={reading.readerPreferences}
      isIndependentScroll
      sourceRevealRequest={view.sourceRevealRequest}
      paragraphReveal={view.paragraphReveal}
      onParagraphRevealHandled={view.clearParagraphReveal}
      closeReadingParagraphNumbers={[...targets.keys()]}
      onShowParagraphReading={(paragraphNumber) => {
        actions.dismissSelectionToolbar();
        navigation.closeExplain();
        navigation.openLayout(analysisLayout);
        view.revealReadingBlock(targets.get(paragraphNumber) ?? paragraphNumber);
      }}
      activeAnchor={locatedAnchor}
      anchors={reading.anchors}
      anchorMarkStatusById={reading.anchorMarkStatusById}
      selectionToolbarPlacement={reading.selectionToolbarPlacement}
      onShowSelectionActions={actions.showSelectionActions}
      onDismissSelectionToolbar={actions.dismissSelectionToolbar}
      onRunSkill={(skill) => {
        view.openExplain(origin, analysisLayout);
        onRunPendingSelectionSkill(skill);
      }}
      onStartNote={() => {
        view.openExplain(origin, analysisLayout);
        onStartPendingSelectionNote();
      }}
      onSelectAnchor={(anchorId) => {
        actions.setActiveAnchorId(anchorId);
        view.openExplain(origin, analysisLayout);
      }}
      onExplainParagraph={(paragraph) => {
        view.openExplain(origin, analysisLayout);
        return actions.runExplainParagraph(paragraph);
      }}
    />
  );

  const startCloseReading = () => {
    navigation.clearArtifactAddress();
    view.closeExplain();
    view.selectCloseReading(null);
    actions.runCloseReadDocument().catch(() => undefined);
  };

  const analysisDetail = (
    <ReaderAnalysisPanel
      reading={reading}
      actions={{ ...actions, selectArtifact: (id) => navigation.openArtifact(id, view.explainOrigin, false) }}
      isDesktopViewport={isDesktopViewport}
      noteEditorAnchorId={noteEditorAnchorId}
      onRunSkill={onRunSkill}
      onStartNote={onStartNote}
      onClearActiveAnchor={onClearActiveAnchor}
      onRetryArtifact={onRetryArtifact}
      view={view}
      onCloseExplain={navigation.closeExplain}
      canShowSource={Boolean(locatedAnchor)}
      onShowSource={() => {
        if (!locatedAnchor) return;
        actions.dismissSelectionToolbar();
        navigation.openLayout(sourceLayout);
        view.revealSource();
      }}
      onShowParagraph={(paragraphNumber) => {
        actions.dismissSelectionToolbar();
        navigation.openLayout(sourceLayout);
        view.revealParagraph(paragraphNumber);
      }}
      onStartCloseReading={startCloseReading}
      visibleReaderLayout={visibleReaderLayout}
      activeCloseReadingEntry={activeCloseReadingEntry}
      closeReadings={closeReadings}
      selectCloseReading={selectCloseReading}
      requestDeleteAnchor={deletion.requestDeleteAnchor}
      requestDeleteArtifact={deletion.requestDeleteArtifact}
    />
  );

  const workspaceContent = (
    <ReaderContent
      showHistory={view.destination === 'history'}
      layout={visibleReaderLayout}
      documentId={reading.activeDocument.id}
      history={
        <HistoryWorkspace
          entries={reading.sessionArtifacts}
          readingPreferences={reading.readerPreferences}
          onOpenEntry={(entry) => navigation.openArtifact(entry.artifact.id)}
          onRequestDeleteArtifact={deletion.requestDeleteArtifact}
        />
      }
      analysis={analysisDetail}
      source={readingSurface}
    />
  );

  return (
    <div className="relative flex h-full min-h-0 flex-col">
      <h1 className="sr-only">{reading.activeDocument.title}</h1>
      <ReaderToolbar
        appChrome={appChrome}
        activeDocument={reading.activeDocument}
        preferences={reading.readerPreferences}
        analysisLanguage={reading.analysisLanguage}
        destination={view.destination}
        readerLayout={visibleReaderLayout}
        isDesktopViewport={isDesktopViewport}
        isSessionsNavigationPinned={isSessionsNavigationPinned}
        onPreferenceChange={actions.updateReaderPreference}
        onAnalysisLanguageChange={actions.updateAnalysisLanguage}
        onReaderLayoutChange={(layout) => {
          actions.dismissSelectionToolbar();
          navigation.openLayout(layout);
        }}
        onOpenHistory={() => {
          actions.dismissSelectionToolbar();
          navigation.openHistory();
        }}
        onClearDocument={actions.clearDocument}
        onOpenLibrary={onOpenLibrary}
        onRenameDocument={(title) => actions.renameDocument(reading.activeDocument.id, title)}
      />
      {navigation.missingArtifact ? (
        <UnavailableResultNotice
          onDismiss={navigation.clearArtifactAddress}
          onOpenHistory={navigation.openHistory}
        />
      ) : null}
      <div className="min-h-0 flex-1">
        {workspaceContent}
      </div>
      <WorkspaceDeleteDialog
        target={deletion.target}
        onCancel={deletion.cancel}
        onConfirm={deletion.confirm}
      />
    </div>
  );
}

interface ReaderContentProps {
  showHistory: boolean;
  layout: ReaderLayout;
  documentId: string;
  history: ReactElement;
  analysis: ReactElement;
  source: ReactElement;
}

function ReaderContent({ showHistory, layout, documentId, history, analysis, source }: ReaderContentProps) {
  if (showHistory) return history;
  if (layout === 'analysis') return analysis;
  if (layout === 'split') {
    return <CloseReadingSplitLayout storageScope={documentId} readingSurface={source} analysisPane={analysis} />;
  }
  return <ReaderWorkspaceLayout readingSurface={source} />;
}
