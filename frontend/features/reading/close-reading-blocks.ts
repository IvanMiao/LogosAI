import { MARKER_LINE } from '@logosai/shared/markers';

export type CloseReadingBlockKind = 'overview' | 'paragraph' | 'synthesis' | 'untagged';

export interface CloseReadingBlock {
  kind: CloseReadingBlockKind;
  /** 1-based position of the source paragraph; only set for `paragraph` blocks. */
  paragraphNumber?: number;
  sourceNumbers?: number[];
  content: string;
}

// A tag still arriving at the end of a stream, such as `[[P5` before its closing brackets.
const PARTIAL_MARKER_AT_END = /(^|\n)[ \t]*[`*]{0,2}\[\[?[A-Z]*\d*(?:,P?\d*){0,7}\]?$/;

function createBlock(tag: string, content: string): CloseReadingBlock {
  if (tag === 'OVERVIEW') return { kind: 'overview', content };
  if (tag === 'SYNTHESIS') return { kind: 'synthesis', content };
  const numbers = tag.split(',').map(part => Number(part.slice(1)));
  return {
    kind: 'paragraph', paragraphNumber: numbers[0], content,
    ...(numbers.length > 1 ? { sourceNumbers: numbers } : {}),
  };
}

/**
 * Splits a paragraph-aligned Close Reading into its tagged blocks.
 * Returns null for readings without tags, which are rendered as one document.
 */
export function parseCloseReadingBlocks(rawContent: string): CloseReadingBlock[] | null {
  const content = rawContent.replace(PARTIAL_MARKER_AT_END, '$1');
  const markers = [...content.matchAll(MARKER_LINE)];
  if (markers.length === 0) return content.trim() ? null : [];

  const blocks: CloseReadingBlock[] = [];
  const preamble = content.slice(0, markers[0].index).trim();
  if (preamble) blocks.push({ kind: 'untagged', content: preamble });

  markers.forEach((marker, position) => {
    const bodyStart = marker.index + marker[0].length;
    const bodyEnd = markers[position + 1]?.index ?? content.length;
    const body = `${marker[2]}\n${content.slice(bodyStart, bodyEnd)}`.trim();
    blocks.push(createBlock(marker[1], body));
  });
  return blocks;
}
