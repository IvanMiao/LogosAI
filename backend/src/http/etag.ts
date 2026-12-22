import { ApiError } from './api-error';

export function formatRevisionEtag(revision: number): string {
  return `"${revision}"`;
}

export function parseRevisionIfMatch(value: string | undefined): number {
  if (!value || !/^"\d+"$/.test(value)) {
    throw new ApiError(428, 'REVISION_REQUIRED', 'Reload LogosAI before saving this reading.');
  }
  const revision = Number(value.slice(1, -1));
  if (!Number.isSafeInteger(revision)) {
    throw new ApiError(422, 'INVALID_REVISION', 'Send a valid reading revision.');
  }
  return revision;
}

function normalizeWeakTag(token: string): string | null {
  const trimmed = token.trim();
  if (!trimmed) return null;
  const unwrapped = trimmed.startsWith('W/') ? trimmed.slice(2) : trimmed;
  return /^"[^"]*"$/.test(unwrapped) ? unwrapped : null;
}

export function matchesIfNoneMatch(header: string | undefined, etag: string): boolean {
  if (!header) return false;
  const target = normalizeWeakTag(etag);
  if (!target) return false;
  return header.split(',').some((part) => {
    const trimmed = part.trim();
    return trimmed === '*' || normalizeWeakTag(trimmed) === target;
  });
}
