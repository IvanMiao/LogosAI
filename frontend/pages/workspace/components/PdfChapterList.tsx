import { useState, type ReactElement } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { chapterRows, toggleChapter } from '@/features/pdf/pdf-chapters';
import type { PdfBook } from '@/features/pdf/pdf-sections';
import { cn } from '@/utils/class-name';

interface PdfChapterListProps {
  book: PdfBook;
  selected: Set<number>;
  onChange: (selection: Set<number>) => void;
}

type Row = ReturnType<typeof chapterRows>[number];

function visibleRows(rows: Row[], closed: Set<number>): Row[] {
  const visible: Row[] = [];
  for (let i = 0; i < rows.length;) {
    const row = rows[i];
    visible.push(row);
    i += closed.has(row.section.start) ? row.size : 1;
  }
  return visible;
}

function collapsedSummary(count: number, children: number): string {
  if (count) return `${count} selected`;
  return `${children} subsection${children === 1 ? '' : 's'}`;
}

function ChapterRow({ row, collapsed, detected, onToggle, onFold }: {
  row: Row;
  collapsed: boolean;
  detected: boolean;
  onToggle: () => void;
  onFold: () => void;
}): ReactElement {
  const { section, size, count } = row;
  const Arrow = collapsed ? ChevronRight : ChevronDown;
  const children = size - 1;
  return (
    <div
      className={cn('flex items-center border-b border-border/20 pe-3 font-sans text-sm', count > 0 ? 'bg-info-subtle' : 'hover:bg-muted/50')}
      style={{ paddingInlineStart: 8 + Math.min(section.level, 4) * 24 }}
    >
      <div className="w-7 shrink-0">
        {children > 0 && (
          <button type="button" className="grid size-6 cursor-pointer place-items-center" onClick={onFold}
            aria-expanded={!collapsed} aria-label={`${collapsed ? 'Expand' : 'Collapse'} ${section.title}`}>
            <Arrow size={16} aria-hidden="true" />
          </button>
        )}
      </div>
      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-3">
        <input type="checkbox" className="size-4 shrink-0 accent-foreground" checked={count === size}
          ref={(el) => { if (el) el.indeterminate = count > 0 && count < size; }} onChange={onToggle} />
        <span className={cn('min-w-0 flex-1 break-words', section.level === 0 && 'font-bold')}>
          {section.title}
          {detected && <small className="ms-1.5 text-muted-foreground">Detected</small>}
        </span>
        {collapsed && children > 0 && <span className="text-xs text-muted-foreground">{collapsedSummary(count, children)}</span>}
        <span className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
          {section.page}{section.page !== section.lastPage && `–${section.lastPage}`}
        </span>
      </label>
    </div>
  );
}

export function PdfChapterList({ book, selected, onChange }: PdfChapterListProps): ReactElement {
  const { sections } = book;
  const [closed, setClosed] = useState(() => new Set(
    sections.length >= 10 ? sections.slice(1).map(({ start }) => start) : [],
  ));
  function fold(start: number) {
    const next = new Set(closed);
    if (!next.delete(start)) next.add(start);
    setClosed(next);
  }
  const visible = visibleRows(chapterRows(sections, selected), closed);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between border-b border-border/25 px-3 py-2 font-mono text-xs font-bold text-muted-foreground">
        <span>{selected.size ? `${selected.size} of ${sections.length} sections selected` :
          `${sections.length} ${book.inferred ? 'detected sections' : 'sections'}`}</span>
        {selected.size > 0 && (
          <button type="button" className="cursor-pointer text-foreground underline" onClick={() => onChange(new Set())}>Clear</button>
        )}
      </div>
      <fieldset className="custom-scrollbar min-w-0 max-h-[34vh] overflow-y-auto md:max-h-[min(46vh,26rem)]">
        <legend className="sr-only">Select chapters</legend>
        {visible.map((row) => (
          <ChapterRow key={row.section.start} row={row} collapsed={closed.has(row.section.start)}
            detected={row.section.inferred && !book.inferred} onFold={() => fold(row.section.start)}
            onToggle={() => onChange(toggleChapter(sections, selected, row.section))} />
        ))}
      </fieldset>
    </div>
  );
}
