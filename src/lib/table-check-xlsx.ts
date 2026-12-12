/**
 * Build a corrected .xlsx from table-check grids (TEN-155 C4).
 * Minimal OOXML via JSZip — same numbers the CSV path used to download.
 */

import JSZip from 'jszip';

import type { TableCheckReport } from '@/lib/dataset-data-ops';
import {
  canUseCorrected,
  formatGridValue,
  tableCheckGrid,
  tableHeading,
  type CheckedTable,
} from '@/lib/table-check-panel';

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function xmlEscape(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function colName(index: number): string {
  let n = index + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function sheetXml(rows: string[][]): string {
  const sheetRows = rows
    .map((row, rowIndex) => {
      const cells = row
        .map((value, colIndex) => {
          const ref = `${colName(colIndex)}${rowIndex + 1}`;
          const text = value ?? '';
          if (text === '') return `<c r="${ref}"/>`;
          return `<c r="${ref}" t="inlineStr"><is><t>${xmlEscape(text)}</t></is></c>`;
        })
        .join('');
      return `<row r="${rowIndex + 1}">${cells}</row>`;
    })
    .join('');
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<sheetData>${sheetRows}</sheetData></worksheet>`
  );
}

function safeSheetName(title: string, used: Set<string>, index: number): string {
  let base =
    title
      .replace(/[\[\]\*\/\\?:]/g, ' ')
      .trim()
      .slice(0, 31) || `Table ${index + 1}`;
  let name = base;
  let suffix = 2;
  while (used.has(name.toLowerCase())) {
    const trim = 31 - ` ${suffix}`.length;
    name = `${base.slice(0, Math.max(1, trim))} ${suffix}`;
    suffix += 1;
  }
  used.add(name.toLowerCase());
  return name;
}

function correctedSheetRows(table: CheckedTable): string[][] {
  const corrected = table.corrected;
  if (!corrected) return [];
  const statistic = tableCheckGrid(table).statistic;
  const banners = corrected.banner_columns || [];
  const weightLabel = (table.weight_text || table.weight || '').toString().trim();
  const rows: string[][] = [[tableHeading(table)]];
  if (weightLabel) {
    rows.push([`Base: All respondents. Weighted by ${weightLabel}. Column %.`]);
  } else {
    rows.push(['Base: All respondents. Column %.']);
  }
  rows.push([]);
  rows.push(['', ...banners.map(banner => banner.label || banner.id || '')]);
  for (const row of corrected.rows || []) {
    const cells = row.cells || [];
    rows.push([
      row.label || '',
      ...banners.map(banner => {
        const cell = cells.find(item => item.banner_id === banner.id) as
          | { percent?: number | null; mean?: number | null; count?: number | null }
          | undefined;
        if (!cell) return '';
        const value =
          statistic === 'mean' ? cell.mean : statistic === 'count' ? cell.count : cell.percent;
        if (value === null || value === undefined) return '';
        // One decimal on shares so a re-check of this file matches (same as the API export).
        if (statistic === 'percent') return `${Number(value).toFixed(1)}%`;
        return formatGridValue(value, statistic);
      }),
    ]);
  }
  return rows;
}

/** Corrected tables as an .xlsx blob (one sheet each). Empty when nothing is fixable. */
export async function correctedTablesXlsx(tables: CheckedTable[]): Promise<Blob | null> {
  const usable = tables.filter(table => canUseCorrected(table));
  if (!usable.length) return null;

  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
      `<Default Extension="xml" ContentType="application/xml"/>` +
      `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
      usable
        .map(
          (_, index) =>
            `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
        )
        .join('') +
      `</Types>`
  );
  zip
    .folder('_rels')
    ?.file(
      '.rels',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
        `</Relationships>`
    );

  const used = new Set<string>();
  const sheetNames = usable.map((table, index) =>
    safeSheetName(table.location || table.title || `Table ${index + 1}`, used, index)
  );
  const workbookSheets = sheetNames
    .map(
      (name, index) =>
        `<sheet name="${xmlEscape(name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`
    )
    .join('');
  zip
    .folder('xl')
    ?.file(
      'workbook.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ` +
        `xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
        `<sheets>${workbookSheets}</sheets></workbook>`
    );
  zip
    .folder('xl')
    ?.folder('_rels')
    ?.file(
      'workbook.xml.rels',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        sheetNames
          .map(
            (_, index) =>
              `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`
          )
          .join('') +
        `</Relationships>`
    );

  const sheets = zip.folder('xl')?.folder('worksheets');
  usable.forEach((table, index) => {
    sheets?.file(`sheet${index + 1}.xml`, sheetXml(correctedSheetRows(table)));
  });

  const bytes = await zip.generateAsync({ type: 'uint8array' });
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy.buffer], { type: XLSX_TYPE });
}

export function downloadBlobFile(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export async function downloadCorrectedTablesXlsx(
  filename: string,
  tables: Array<TableCheckReport['tables'][number]>
): Promise<boolean> {
  const blob = await correctedTablesXlsx(tables);
  if (!blob) return false;
  downloadBlobFile(filename, blob);
  return true;
}
