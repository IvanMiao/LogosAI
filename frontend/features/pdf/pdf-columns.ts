import type { Line } from './pdf-layout';

// A candidate gutter ends at a repeated left edge inside the page. Limit the
// number of cuts so even pages containing many thousands of glyphs stay bounded.
function gutters(lines: Line[], width: number): number[] {
  const starts = new Map<number, number>();
  for (const line of lines) {
    if (line.x < width * 0.24 || line.x > width * 0.81) continue;
    const x = Math.round(line.x / 3) * 3;
    starts.set(x, (starts.get(x) ?? 0) + 1);
  }
  return [...starts].filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1]).slice(0, 6).map(([x]) => x);
}

function prose(line: Line): boolean {
  return /\p{Script=Han}{4}|\p{L}{8}|\p{L}{2}\s+\p{L}{2}/u.test(line.text);
}

function textColumn(column: Line[]): boolean {
  // A separated running head must not turn a column of numbers into prose.
  const lines = column.filter((line, i) => {
    if (!line.edge) return true;
    const adjacent = i === 0 ? column[1] : column[i - 1];
    return Math.abs(line.y - adjacent.y) < line.size * 1.8;
  });
  if (lines.length < 2) return false;
  const labels = lines.filter((line) => /:$|^[$#]\s/.test(line.text));
  if (labels.length >= lines.length / 3) return false;
  return lines.filter(prose).length >= lines.length / 3;
}

function parallel(left: Line[], right: Line[], width: number): boolean {
  if (left.length < 2 || right.length < 2) return false;
  if (Math.max(left.length, right.length) > 3 * Math.min(left.length, right.length)) return false;
  const top = Math.min(left[0].y, right[0].y);
  const bottom = Math.max(left[left.length - 1].y, right[right.length - 1].y);
  if (top <= bottom || Math.abs(left[0].x - right[0].x) < width * 0.17) return false;
  // Short, aligned cells and right-aligned folios are usually tables or a TOC.
  return textColumn(left) && textColumn(right);
}

function splitAt(lines: Line[], x: number, width: number): Line[][] | undefined {
  const bands: Line[][] = [];
  let left: Line[] = [];
  let right: Line[] = [];
  let start = 0;
  let found = false;
  function flush(end: number) {
    if (parallel(left, right, width)) {
      bands.push(left, right);
      found = true;
    } else if (end > start) {
      bands.push(lines.slice(start, end));
    }
    left = [];
    right = [];
    start = end + 1;
  }
  for (const [i, line] of lines.entries()) {
    if (line.x >= x - 2) right.push(line);
    else if (line.right <= x - line.size * 0.65) left.push(line);
    else {
      // A spanning title or full-width paragraph interrupts both columns.
      flush(i);
      bands.push([line]);
    }
  }
  flush(lines.length);
  return found ? bands : undefined;
}

function rowOrder(lines: Line[]): Line[] {
  const result: Line[] = [];
  for (const line of lines) {
    const previous = result[result.length - 1];
    if (previous && previous.y === line.y && line.x >= previous.right) {
      previous.text += ' ' + line.text;
      previous.right = line.right;
    } else {
      result.push(line);
    }
  }
  return result;
}

export function columnOrder(lines: Line[], width: number, depth = 0): Line[] {
  if (lines.length < 4 || depth >= 2) return rowOrder(lines);
  for (const x of gutters(lines, width)) {
    const bands = splitAt(lines, x, width);
    if (bands) return bands.flatMap((band) => columnOrder(band, width, depth + 1));
  }
  return rowOrder(lines);
}
