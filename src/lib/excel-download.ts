export type ExcelDownload = {
  filename: string;
  mediaType: string;
  downloadUrl?: string;
  excelBase64?: string;
};

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function fromRecord(record: Record<string, unknown>): ExcelDownload | null {
  const download = record.download;
  if (download && typeof download === 'object') {
    const file = download as Record<string, unknown>;
    const url = typeof file.download_url === 'string' ? file.download_url.trim() : '';
    if (url) {
      return {
        filename:
          typeof file.filename === 'string' && file.filename ? file.filename : 'banner.xlsx',
        mediaType:
          typeof file.media_type === 'string' && file.media_type ? file.media_type : XLSX_TYPE,
        downloadUrl: url,
      };
    }
  }
  const url = typeof record.download_url === 'string' ? record.download_url.trim() : '';
  if (url) {
    return {
      filename:
        typeof record.excel_filename === 'string' && record.excel_filename
          ? record.excel_filename
          : typeof record.filename === 'string' && record.filename
            ? record.filename
            : 'banner.xlsx',
      mediaType: XLSX_TYPE,
      downloadUrl: url,
    };
  }
  if (typeof record.excel_screener_base64 === 'string' && record.excel_screener_base64) {
    return {
      filename:
        typeof record.excel_filename === 'string' && record.excel_filename
          ? record.excel_filename
          : 'segment_typing_screener.xlsx',
      mediaType: XLSX_TYPE,
      excelBase64: record.excel_screener_base64,
    };
  }
  return null;
}

/** Artifact returned on a tool result or a saved run. One level of nesting, no cycles. */
export function excelDownloadFromResult(result: unknown, depth = 0): ExcelDownload | null {
  if (depth > 3 || !result || typeof result !== 'object') return null;
  const record = result as Record<string, unknown>;
  const direct = fromRecord(record);
  if (direct) return direct;
  if (record.exports && typeof record.exports === 'object') {
    const nested = fromRecord(record.exports as Record<string, unknown>);
    if (nested) return nested;
  }
  if (record.result && typeof record.result === 'object') {
    return excelDownloadFromResult(record.result, depth + 1);
  }
  return null;
}

export function excelDownloadFromToolResults(
  results: Array<Record<string, unknown>> | undefined
): ExcelDownload | null {
  if (!results?.length) return null;
  for (const entry of results) {
    const found = excelDownloadFromResult(entry);
    if (found) return found;
  }
  return null;
}

export type ExportDownload = {
  filename: string;
  key: string;
  expires?: number;
};

function pushExportDownload(
  found: ExportDownload[],
  seen: Set<string>,
  source: Record<string, unknown> | null | undefined
): void {
  if (!source) return;
  const filename =
    (typeof source.filename === 'string' && source.filename) ||
    (typeof source.name === 'string' && source.name) ||
    '';
  const key = typeof source.key === 'string' ? source.key : '';
  if (!filename || !key || seen.has(key)) return;
  seen.add(key);
  found.push({
    filename,
    key,
    expires: typeof source.expires === 'number' ? source.expires : undefined,
  });
}

/** Signed files on a tool result. The URL is left on the wire and is not kept. */
export function downloadsFromToolResults(
  results: Array<Record<string, unknown>> | undefined
): ExportDownload[] {
  if (!results?.length) return [];
  const found: ExportDownload[] = [];
  const seen = new Set<string>();
  for (const entry of results) {
    const downloads = entry.downloads;
    if (Array.isArray(downloads)) {
      for (const item of downloads) {
        if (!item || typeof item !== 'object') continue;
        pushExportDownload(found, seen, item as Record<string, unknown>);
      }
    }
    // Finished client-deck turns often store the file on exports / top-level
    // key (saved session) without a downloads[] array — still offer Download.
    pushExportDownload(found, seen, entry);
    if (entry.exports && typeof entry.exports === 'object') {
      pushExportDownload(found, seen, entry.exports as Record<string, unknown>);
    }
    if (entry.result && typeof entry.result === 'object') {
      const nested = entry.result as Record<string, unknown>;
      pushExportDownload(found, seen, nested);
      if (nested.exports && typeof nested.exports === 'object') {
        pushExportDownload(found, seen, nested.exports as Record<string, unknown>);
      }
    }
  }
  return found;
}

export async function openSignedDownload(file: ExportDownload): Promise<void> {
  if (typeof document === 'undefined') return;
  const { apiClient } = await import('@/lib/api-client');
  const signed = await apiClient.assistant.signExport(file.key);
  const link = document.createElement('a');
  link.href = signed.url;
  link.download = signed.filename || file.filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export async function downloadExcelArtifact(file: ExcelDownload): Promise<void> {
  if (typeof document === 'undefined') return;
  if (file.excelBase64) {
    const bytes = Uint8Array.from(atob(file.excelBase64), ch => ch.charCodeAt(0));
    const blob = new Blob([bytes], { type: file.mediaType });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = file.filename;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(link.href);
    return;
  }
  if (!file.downloadUrl) return;
  const { downloadJobFile } = await import('@/lib/dataset-job');
  await downloadJobFile({ download_url: file.downloadUrl, filename: file.filename }, file.filename);
}
