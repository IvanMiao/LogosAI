import { documentSourceTypes, anchorScopes, artifactTypes, artifactStatuses } from '@logosai/shared/reading';
import { z } from 'zod';
import { MAX_ROW_TEXT_BYTES, ROW_SIZE_ERROR } from '@logosai/shared/reading-limits';

const encoder = new TextEncoder();
const bytes = (value: string) => encoder.encode(value).byteLength;
const rowText = z.string().refine(value => bytes(value) <= MAX_ROW_TEXT_BYTES, ROW_SIZE_ERROR);

const IsoDateSchema = z.string().datetime({ offset: true });
const IdSchema = z.string().trim().min(1).max(240);
const NonNegativeIntSchema = z.number().int().nonnegative();

export const DocumentSourceMetaSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('pdf'),
    pages: z.string().max(3200).regex(/^\d{1,4}(-\d{1,4})?(, \d{1,4}(-\d{1,4})?)*$/).optional(),
    totalPages: z.number().int().positive().max(100_000).optional(),
    fileName: z.string().trim().min(1).max(255).optional(),
  }).strict(),
  z.object({
    kind: z.literal('file'),
    fileName: z.string().trim().min(1).max(255).optional(),
    mimeType: z.string().trim().min(1).max(128).optional(),
  }).strict(),
]);

export const ArtifactProvenanceSchema = z.object({
  model: z.string().trim().min(1).max(128).optional(),
  promptVersion: z.string().trim().min(1).max(64).optional(),
  contextPolicy: z.string().trim().min(1).max(64).optional(),
  latencyMs: NonNegativeIntSchema.optional(),
  usage: z.object({
    inputTokens: NonNegativeIntSchema.optional(),
    outputTokens: NonNegativeIntSchema.optional(),
    thinkingTokens: NonNegativeIntSchema.optional(),
  }).strict().optional(),
}).strict();

const ReadingDocumentSchema = z
  .object({
    id: IdSchema,
    title: z.string().trim().min(1).max(160),
    text: rowText.min(1),
    sourceType: z.enum(documentSourceTypes),
    sourceMeta: DocumentSourceMetaSchema.optional(),
    createdAt: IsoDateSchema,
    updatedAt: IsoDateSchema,
    lastOpenedAt: IsoDateSchema.optional(),
  })
  .strict();

const ReadingAnchorSchema = z
  .object({
    id: IdSchema,
    documentId: IdSchema,
    scope: z.enum(anchorScopes),
    quote: rowText,
    quoteHash: z.string().min(1).max(128),
    startOffset: z.number().int().nonnegative(),
    endOffset: z.number().int().positive(),
    createdAt: IsoDateSchema,
  })
  .strict()
  .refine((anchor) => anchor.scope === 'document' || anchor.quote.length > 0, {
    message: 'Non-document anchors must include a quote.',
  })
  .refine((anchor) => anchor.endOffset > anchor.startOffset, {
    message: 'Anchor end offset must follow its start offset.',
  });

const ReadingArtifactSchema = z
  .object({
    id: IdSchema,
    documentId: IdSchema,
    anchorId: IdSchema,
    type: z.enum(artifactTypes),
    title: z.string().trim().min(1).max(160),
    content: rowText,
    status: z.enum(artifactStatuses),
    createdAt: IsoDateSchema,
    updatedAt: IsoDateSchema,
    requestId: z.string().max(240).optional(),
    traceId: z.string().max(240).optional(),
    errorMessage: z.string().max(2_000).optional(),
    provenance: ArtifactProvenanceSchema.optional(),
  })
  .strict();

function validateUniqueIds(
  ids: string[],
  field: 'anchors' | 'artifacts',
  context: z.RefinementCtx,
): Set<string> {
  const seen = new Set<string>();
  ids.forEach((id, index) => {
    if (seen.has(id)) {
      context.addIssue({
        code: 'custom',
        path: [field, index, 'id'],
        message: 'Duplicate entity ID in reading session.',
      });
    }
    seen.add(id);
  });
  return seen;
}

export const ReadingSessionSnapshotSchema = z
  .object({
    document: ReadingDocumentSchema,
    activeAnchorId: IdSchema.nullable(),
    anchors: z.array(ReadingAnchorSchema).max(500),
    artifacts: z.array(ReadingArtifactSchema).max(2_000),
  })
  .strict()
  .superRefine((snapshot, context) => {
    const anchorIds = validateUniqueIds(
      snapshot.anchors.map((anchor) => anchor.id),
      'anchors',
      context,
    );
    validateUniqueIds(
      snapshot.artifacts.map((artifact) => artifact.id),
      'artifacts',
      context,
    );

    snapshot.anchors.forEach((anchor, index) => {
      if (anchor.documentId !== snapshot.document.id) {
        context.addIssue({
          code: 'custom',
          path: ['anchors', index, 'documentId'],
          message: 'Anchor belongs to a different reading session.',
        });
      }
    });

    snapshot.artifacts.forEach((artifact, index) => {
      if (
        artifact.documentId !== snapshot.document.id
        || !anchorIds.has(artifact.anchorId)
      ) {
        context.addIssue({
          code: 'custom',
          path: ['artifacts', index],
          message: 'Entry must belong to an anchor in this reading session.',
        });
      }
    });

    if (snapshot.activeAnchorId && !anchorIds.has(snapshot.activeAnchorId)) {
      context.addIssue({
        code: 'custom',
        path: ['activeAnchorId'],
        message: 'Active anchor does not exist in this reading session.',
      });
    }
  });
