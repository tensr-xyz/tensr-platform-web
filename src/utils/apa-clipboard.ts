import type { AnalysisReportTable } from '@/lib/analysis-report-types';
import {
  getOutputStyle,
  isItalicHeader,
  restyleColumnHeaders,
  restylePValueCells,
  roundCells,
  tableCaption,
  type OutputStyleId,
} from '@/lib/output-styles';

/** Rich HTML table for Word/Docs — APA horizontal rules only. */
export function tableToApaHtml(table: AnalysisReportTable): string {
  const title = table.apa_title || table.title;
  const notes = table.notes?.length
    ? `<p style="font-size:11pt;font-style:italic;margin:8px 0 0 0;">${table.notes.join(' ')}</p>`
    : '';
  const head = table.columns
    .map(
      (c, i) =>
        `<th style="border:none;border-bottom:1.5pt solid #000;padding:4px 8px;text-align:${
          i === 0 ? 'left' : 'center'
        };font-weight:bold;">${escapeHtml(c)}</th>`
    )
    .join('');
  const bodyRows = table.rows
    .map(
      (row, ri) =>
        `<tr>${row
          .map(
            (cell, ci) =>
              `<td style="border:none;${
                ri === 0 ? 'border-top:1.5pt solid #000;' : ''
              }padding:4px 8px;text-align:${ci === 0 ? 'left' : 'right'};">${escapeHtml(cell)}</td>`
          )
          .join('')}</tr>`
    )
    .join('');
  return `<div><p style="font-size:12pt;font-style:italic;margin:0 0 8px 0;">${escapeHtml(title)}</p><table style="border-collapse:collapse;border:none;font-size:11pt;font-family:Times New Roman,serif;"><thead><tr>${head}</tr></thead><tbody>${bodyRows}</tbody><tfoot><tr><td colspan="${table.columns.length}" style="border:none;border-top:1.5pt solid #000;height:0;padding:0;"></td></tr></tfoot></table>${notes}</div>`;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function copyTableRich(
  table: AnalysisReportTable,
  plainTsv: string,
  styleId?: OutputStyleId | string
): Promise<boolean> {
  const html = styleId
    ? tableToStyledHtml(
        { ...table, title: table.apa_title || table.title, notes: table.notes },
        styleId
      )
    : tableToApaHtml(table);
  try {
    if (typeof ClipboardItem !== 'undefined') {
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': new Blob([html], { type: 'text/html' }),
          'text/plain': new Blob([plainTsv], { type: 'text/plain' }),
        }),
      ]);
      return true;
    }
  } catch {
    /* fall through */
  }
  try {
    await navigator.clipboard.writeText(plainTsv);
    return true;
  } catch {
    return false;
  }
}

type StyledTableInput = {
  title: string;
  columns: string[];
  rows: string[][];
  notes?: string[];
};

/** Rich HTML table in an academic style: caption, rules or grid, italic symbols, p format. */
export function tableToStyledHtml(
  table: StyledTableInput,
  styleId: OutputStyleId | string,
  options: { number?: string | number; decimals?: number | null; note?: string } = {}
): string {
  const st = getOutputStyle(styleId);
  const columns = restyleColumnHeaders(table.columns, st);
  const rows = restylePValueCells(
    roundCells(table.rows, table.columns, options.decimals),
    table.columns,
    st
  );
  const [label, caption] = tableCaption(st, options.number ?? 1, table.title);
  const grid = st.tableRules === 'grid';
  const font = `font-family:${st.font},${st.font === 'Arial' ? 'Helvetica,sans-serif' : 'serif'};font-size:${st.fontSizePt - 1}pt;`;
  const rule = '1.5pt solid #000';
  const cellBorder = grid ? 'border:1px solid #000;' : 'border:none;';
  const head = columns
    .map((column, index) => {
      const shown = isItalicHeader(column, st)
        ? `<i>${escapeHtml(column)}</i>`
        : escapeHtml(column);
      const rules = grid ? '' : `border-top:${rule};border-bottom:${rule};`;
      return `<th style="${cellBorder}${rules}padding:4px 8px;text-align:${index === 0 ? 'left' : 'center'};font-weight:${grid ? 'bold' : 'normal'};">${shown}</th>`;
    })
    .join('');
  const body = rows
    .map((row, rowIndex) => {
      const last = rowIndex === rows.length - 1 && !grid ? `border-bottom:${rule};` : '';
      return `<tr>${row
        .map(
          (cell, index) =>
            `<td style="${cellBorder}${last}padding:4px 8px;text-align:${index === 0 ? 'left' : 'right'};">${escapeHtml(cell)}</td>`
        )
        .join('')}</tr>`;
    })
    .join('');
  const noteText = options.note ?? table.notes?.join(' ') ?? '';
  const note = noteText
    ? `<p style="${font}margin:8px 0 0 0;"><i>${escapeHtml(st.notePrefix)}</i> ${escapeHtml(noteText)}</p>`
    : '';
  const labelHtml = st.caption === 'apa' ? `<b>${escapeHtml(label)}</b>` : escapeHtml(label);
  const captionHtml = caption
    ? `<p style="${font}font-style:italic;margin:0 0 8px 0;">${escapeHtml(caption)}</p>`
    : '';
  return `<div><p style="${font}margin:0 0 2px 0;">${labelHtml}</p>${captionHtml}<table style="border-collapse:collapse;${font}"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>${note}</div>`;
}
