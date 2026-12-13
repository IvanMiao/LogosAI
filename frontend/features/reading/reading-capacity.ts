import { MAX_ROW_TEXT_BYTES } from '@logosai/shared/reading-limits';

export function exceedsRowBudget(...columns: string[]): boolean {
  const encoder = new TextEncoder();
  return columns.reduce((total, text) => total + encoder.encode(text).byteLength, 0) > MAX_ROW_TEXT_BYTES;
}
