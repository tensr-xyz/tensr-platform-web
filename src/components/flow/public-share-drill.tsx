'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Table } from '@/components/ui/table';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/rest';
import { NumberTracePopover } from '@/components/flow/number-trace-popover';
import {
  bannerColumns,
  bannerHeading,
  lettersFor,
  type BannerCell,
  type BannerColumn,
  type BannerRow,
  type SigLetter,
} from '@/lib/flow-survey';
import { publicDrillTraceFromCell } from '@/lib/number-trace';
import './public-share-drill.css';

function cellPercent(cell: BannerCell | undefined, digits: number): string {
  if (cell?.percent == null || !Number.isFinite(cell.percent)) return '—';
  return `${cell.percent.toFixed(digits)}%`;
}

/**
 * Paper TEN-171 · public viewer number drill-down.
 * Click a figure → number-trace detail. No respondents list, no comment.
 */
export function PublicShareDrill({
  book,
  digits = 0,
  pageBaseN = null,
}: {
  book: Record<string, unknown>;
  digits?: number;
  /** Same n the public page Base line shows (TEN-171 C1). */
  pageBaseN?: number | null;
}) {
  const columns = bannerColumns(book);
  const rows = ((book.rows as BannerRow[]) || []).filter(row => {
    const kind = String(row.kind || 'value');
    return !['mean', 'sd', 'base', 'header'].includes(kind);
  });
  const letters = (book.letters as SigLetter[]) || [];
  const lettersShown = String(book.significance_display || 'column_letters') === 'column_letters';
  const [picked, setPicked] = useState('');

  if (!columns.length || !rows.length) return null;

  return (
    <div className="pv-drill" data-testid="public-share-drill">
      <div className="pv-drill-scroll" data-testid="public-share-drill-scroll">
        <Table className="flow-table output-grid pv-drill-grid">
          <thead>
            <tr>
              <th scope="col" className="pv-drill-stub" data-sticky-stub="true" />
              {columns.map((column: BannerColumn) => (
                <th key={column.id} scope="col">
                  {bannerHeading(column, String(book.audience_label || ''))}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <tr key={row.id}>
                <th scope="row" className="pv-drill-stub" data-sticky-stub="true">
                  {row.label || row.id}
                </th>
                {columns.map((column: BannerColumn) => {
                  const cell = (row.cells || []).find(item => item.banner_id === column.id);
                  const letter = lettersShown ? lettersFor(letters, row.id, column.id) : '';
                  const cellKey = `${row.id}:${column.id}`;
                  const trace = publicDrillTraceFromCell(book, row, column, cell, letter, {
                    digits,
                    figure: 'percent',
                    pageBaseN,
                  });
                  return (
                    <td key={column.id}>
                      <Popover
                        open={picked === cellKey}
                        onOpenChange={open => {
                          if (open) setPicked(cellKey);
                          else if (picked === cellKey) setPicked('');
                        }}
                      >
                        <PopoverTrigger asChild>
                          <Button
                            className="pv-drill-cell"
                            type="button"
                            data-active={picked === cellKey ? 'true' : undefined}
                            aria-label={`${row.label || row.id} · ${bannerHeading(column)}`}
                          >
                            {cellPercent(cell, digits)}
                            {letter ? <span className="pv-drill-letter"> {letter}</span> : null}
                          </Button>
                        </PopoverTrigger>
                        {trace ? (
                          <PopoverContent
                            align="start"
                            sideOffset={8}
                            className="number-trace-popover"
                          >
                            {/* Public links: detail only — never Show respondents / Comment. */}
                            <NumberTracePopover trace={trace} />
                          </PopoverContent>
                        ) : null}
                      </Popover>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </Table>
      </div>
    </div>
  );
}
