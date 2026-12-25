import type { Line } from './pdf-layout';

const folio = /^(?:[-–—]?\s*\d{1,4}\s*[-–—]?|page \d+(?: of \d+)?)$/i;
const heading = /^(?:(?:chapter|part|chapitre|partie|book|livre)\s|第.+[章节篇部卷])/iu;

function signature(line: Line): string {
  const label = line.text.replace(/^\d+\s+|\s+\d+$/g, '').toLowerCase();
  const y = line.pageHeight ? line.y / line.pageHeight * 100 : line.y;
  return [label, Math.round(y), Math.round(line.x / 12), Math.round(line.size)].join('|');
}

function candidate(line: Line, adjacent?: Line): boolean {
  if (!line.edge || line.block !== undefined || !adjacent) return false;
  if (line.text.length > 100 || /[.!?。！？»”]$/u.test(line.text)) return false;
  if (heading.test(line.text) && !/\d.+\s\d+$/.test(line.text)) return false;
  return line.size <= adjacent.size * 1.25 && Math.abs(line.y - adjacent.y) >= 1.8 * line.size;
}

// Only the outermost baselines can be running furniture. A repeated first
// sentence inside the body or a footnote next to it is not sufficient evidence.
function candidates(page: Line[]): Line[] {
  const sorted = page.slice().sort((a, b) => b.y - a.y);
  const last = sorted.length - 1;
  if (last < 1) return [];
  const top = sorted[0].y;
  const bottom = sorted[last].y;
  const below = sorted.find((line) => line.y < top);
  const above = sorted.reverse().find((line) => line.y > bottom);
  return sorted.filter((line) => (line.y === top && candidate(line, below))
    || (line.y === bottom && candidate(line, above)));
}

export function cleanMargins(pages: Line[][]): Line[][] {
  const occurrences = new Map<string, Line[]>();
  const hidden = new Set<Line>();
  for (const page of pages) {
    for (const line of candidates(page)) {
      const key = signature(line);
      const group = occurrences.get(key) ?? [];
      if (group[group.length - 1]?.page !== line.page) group.push(line);
      occurrences.set(key, group);
    }
  }
  // Nearby occurrences include alternating left/right page templates.
  for (const group of occurrences.values()) {
    for (let i = 2; i < group.length; i++) {
      if (group[i].page - group[i - 2].page > 6) continue;
      hidden.add(group[i - 2]).add(group[i - 1]).add(group[i]);
    }
  }
  return pages.map((page) => page.filter((line) => {
    if (!line.edge || line.block !== undefined) return true;
    return !line.artifact && !hidden.has(line) && !folio.test(line.text);
  }));
}
