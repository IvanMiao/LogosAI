const DISPLAY_MARKER = /[`*]{0,2}\[\[(OVERVIEW|SYNTHESIS|P\d+(?:,P\d+){0,7})\]\]?[`*]{0,2}/g;
const PARTIAL_MARKER_AT_END = /[`*]{0,2}\[(?:\[([A-Z]*\d*(?:,P?\d*){0,7})\]?)?$/;

export function formatCloseReadingTags(text: string): string {
  const formatted = text.replace(DISPLAY_MARKER, (_marker, tag: string) => {
    if (tag === 'OVERVIEW') return 'Overview';
    if (tag === 'SYNTHESIS') return 'Synthesis';
    return `¶${tag.slice(1).replace(/,P/g, ', ¶')}`;
  });
  return formatted.replace(PARTIAL_MARKER_AT_END, (marker: string, tag: string = '') => (
    'OVERVIEW'.startsWith(tag) || 'SYNTHESIS'.startsWith(tag) || /^P\d*(?:,P?\d*){0,7}$/.test(tag)
      ? '' : marker
  ));
}
