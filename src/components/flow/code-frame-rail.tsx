'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { flowJson } from '@/lib/flow-api';
import { useOptionalQueryClient } from '@/hooks/api/use-project-data';
import { invalidateDatasetColumnReads } from '@/lib/project-query-cache';
import {
  CODEFRAME_IMPORT_MODES,
  codeframeImportSummary,
  codesForImportMode,
  keepPrecodedImportRequest,
  shouldUseImportFrameApply,
  textColumnFromCodeColumn,
  type CodeframeImportMode,
  type CodeframeImportParsed,
  type CodeframeTheme,
} from '@/lib/codeframe-import';
import {
  columnValuesRequestPath,
  resolveDatasetColumnName,
  type NamedColumn,
} from '@/lib/dataset-column-name';
import {
  CODE_FRAME_FAILED_CAPTION,
  CODE_FRAME_LOADING_CAPTION,
  codeFrameBase,
  codeFrameShare,
  lockedThemeCounts,
  shouldAcceptColumnValuesPage,
} from '@/lib/file-wide-column-shares';
import { Loader } from '@/components/molecules/loading';
import { BackCodeDialog } from '@/components/flow/back-code-dialog';
import { MergeCodeDialog } from '@/components/flow/merge-code-dialog';
import { TranslateOpenEndDialog } from '@/components/flow/translate-open-end-dialog';
import './code-frame-rail.css';

type CodeRow = { id: string; label: string; count: number };

function rowsFrom(values: string[]): { codes: CodeRow[]; blank: number } {
  const counts = new Map<string, number>();
  let blank = 0;
  for (const value of values) {
    const text = value.trim();
    if (!text || text === '—') {
      blank += 1;
      continue;
    }
    // Multi-response cells are pipe-joined; count each theme once per respondent.
    const parts = [
      ...new Set(
        text
          .split('|')
          .map(part => part.trim())
          .filter(Boolean)
      ),
    ];
    if (!parts.length) {
      blank += 1;
      continue;
    }
    for (const part of parts) {
      counts.set(part, (counts.get(part) || 0) + 1);
    }
  }
  const codes = [...counts.entries()]
    .map(([label, count]) => ({ id: label, label, count }))
    .sort((a, b) => b.count - a.count);
  return { codes, blank };
}

/** Whole-file theme counts from /columns/.../values (Paper 4d · % of N). */
export function rowsFromFileCounts(
  counts: Record<string, number>,
  valueLabels: Record<string, string> = {},
  missing = 0
): { codes: CodeRow[]; blank: number } {
  // Keep the stored code id as `id` so Merge / Lock / See all hit the cells and frame API.
  const codes = Object.entries(counts)
    .map(([code, count]) => {
      const label = valueLabels[code] || code;
      return { id: code, label, count: Number(count || 0) };
    })
    .filter(row => row.label && row.label !== '—')
    .sort((a, b) => b.count - a.count);
  return { codes, blank: missing };
}

/** A multi-coded cell matches a theme by stored id or by its display label. */
export function cellHasTheme(cell: string, theme: { id: string; label: string }): boolean {
  const parts = String(cell || '')
    .split('|')
    .map(part => part.trim())
    .filter(Boolean);
  const id = String(theme.id || '').trim();
  const label = String(theme.label || '').trim();
  return parts.some(part => part === id || (label !== '' && part === label));
}

const POLARITY_MARK = /\s*[:·\-–—]\s*(positive|negative)\s*$/i;

/** Pair praise/complaint themes that share a stem ("Coffee: positive" + "Coffee: negative"). */
export function polarityThemePairs(codes: { id: string; label: string }[]): {
  stem: string;
  positive: { id: string; label: string };
  negative: { id: string; label: string };
}[] {
  const buckets = new Map<
    string,
    { positive?: { id: string; label: string }; negative?: { id: string; label: string } }
  >();
  for (const code of codes) {
    const label = String(code.label || '').trim();
    const match = label.match(POLARITY_MARK);
    if (!match) continue;
    const stem = label.slice(0, match.index).trim();
    if (!stem) continue;
    const key = stem.toLowerCase();
    const side = match[1].toLowerCase() as 'positive' | 'negative';
    const bucket = buckets.get(key) || {};
    bucket[side] = { id: code.id, label };
    buckets.set(key, bucket);
  }
  const pairs: {
    stem: string;
    positive: { id: string; label: string };
    negative: { id: string; label: string };
  }[] = [];
  for (const [stemKey, bucket] of buckets) {
    if (!bucket.positive || !bucket.negative) continue;
    const stem =
      bucket.positive.label.replace(POLARITY_MARK, '').trim() ||
      bucket.negative.label.replace(POLARITY_MARK, '').trim() ||
      stemKey;
    pairs.push({ stem, positive: bucket.positive, negative: bucket.negative });
  }
  return pairs;
}

async function pollApply(
  datasetId: string,
  body: Record<string, unknown>
): Promise<{ datasetId: string; codeColumn: string }> {
  let jobId: string | null = null;
  for (;;) {
    const applied: Record<string, unknown> = await flowJson(
      `/datasets/${datasetId}/open-end/apply`,
      {
        method: 'POST',
        body: JSON.stringify({ ...body, job_id: jobId }),
      }
    );
    if (applied.done) {
      const nextId = String(applied.derived_dataset_id || '');
      if (!nextId) throw new Error('The themes were saved but no new version came back.');
      return {
        datasetId: nextId,
        codeColumn: String(applied.code_column || ''),
      };
    }
    if (!applied.job_id) throw new Error('Coding stopped before it finished.');
    jobId = String(applied.job_id);
  }
}

export function CodeFrameRail({
  datasetId,
  projectId,
  column,
  columns: columnMeta = [],
  title,
  question = '',
  textColumn: textColumnProp,
  values,
  texts = [],
  onFilter,
  onUseAsBanner,
  onApplied,
}: {
  datasetId?: string;
  /** Project id opens the K2 merge-code dialog (TEN-303 C98). */
  projectId?: string;
  column: string;
  /** Optional metadata so a label ref still resolves to the stored name. */
  columns?: NamedColumn[];
  title: string;
  question?: string;
  /** Verbatim column when the coded name is not `*_codes` / `*_themes`. */
  textColumn?: string;
  values: string[];
  texts?: string[];
  /** Whole-file theme filter (See all). Prefer theme id; label is for the chip copy. */
  onFilter?: (theme: { id: string; label: string }) => void;
  onUseAsBanner?: () => void;
  onApplied?: (datasetId: string) => void;
}) {
  const apiColumn = resolveDatasetColumnName(column, columnMeta);
  const queryClient = useOptionalQueryClient();
  const [{ codes, blank }, setFrame] = useState(() => rowsFrom(values));
  const [baseN, setBaseN] = useState(values.length || 0);
  const [answeredN, setAnsweredN] = useState<number | null>(null);
  const [fileMissing, setFileMissing] = useState(0);
  const [locked, setLocked] = useState<Record<string, number>>({});
  const [fileWideReady, setFileWideReady] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [selected, setSelected] = useState<string[]>([]);
  const [openId, setOpenId] = useState(codes[0]?.id || '');
  const [rename, setRename] = useState('');
  const [split, setSplit] = useState<{ left: string; right: string } | null>(null);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [importPreview, setImportPreview] = useState<{
    filename: string;
    parsed: CodeframeImportParsed;
  } | null>(null);
  const [importMode, setImportMode] = useState<CodeframeImportMode>('replace');
  const [translateOpen, setTranslateOpen] = useState(false);
  const [backCodeOpen, setBackCodeOpen] = useState(false);
  const [mergeOpen, setMergeOpen] = useState<{ source: string; into?: string } | null>(null);
  const [mergePolarity, setMergePolarity] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const signature = `${apiColumn}\n${values.join('\n')}`;
  useEffect(() => {
    // Preview page changes must not clobber whole-file % after they have loaded.
    if (fileWideReady) return;
    const next = rowsFrom(values);
    setFrame(next);
    setBaseN(values.length || 0);
    setOpenId(next.codes[0]?.id || '');
    setSelected([]);
    setRename('');
    setSplit(null);
    setError('');
    setImportPreview(null);
    setImportMode('replace');
  }, [signature, fileWideReady, values]);
  // File-wide counts and base (Paper 4d · "% of 2,259"), not the preview window.
  useEffect(() => {
    if (!datasetId || !apiColumn) return;
    let live = true;
    let attempt = 0;
    const timers: number[] = [];
    setFileWideReady(false);
    setLoadFailed(false);
    const load = () => {
      attempt += 1;
      const giveUp = () => {
        if (!live) return;
        if (attempt < 3) {
          timers.push(window.setTimeout(load, 300 * attempt));
          return;
        }
        // Never fall back to preview shares under a whole-file caption: say it did not load.
        setLoadFailed(true);
      };
      void flowJson<{
        counts?: Record<string, number>;
        value_labels?: Record<string, string>;
        missing?: number;
        n?: number;
        answered_n?: number;
        locked_counts?: Record<string, number>;
      }>(columnValuesRequestPath(datasetId, apiColumn))
        .then(page => {
          if (!live) return;
          if (!shouldAcceptColumnValuesPage(page)) {
            giveUp();
            return;
          }
          const next = rowsFromFileCounts(
            page.counts || {},
            page.value_labels || {},
            page.missing || 0
          );
          setFrame(next);
          setBaseN(Number(page.n) || 0);
          setFileMissing(Number(page.missing) || 0);
          setAnsweredN(page.answered_n == null ? null : Number(page.answered_n) || 0);
          setLocked(page.locked_counts || {});
          setFileWideReady(true);
          setOpenId(current => current || next.codes[0]?.id || '');
        })
        .catch(giveUp);
    };
    load();
    return () => {
      live = false;
      for (const timer of timers) window.clearTimeout(timer);
    };
  }, [datasetId, apiColumn, reloadKey]);
  // With no dataset there is no file to read: the rows given are the whole frame.
  const settled = fileWideReady || !datasetId;
  const shown = datasetId
    ? codeFrameBase(
        fileWideReady
          ? { n: baseN, missing: fileMissing, answered_n: answeredN ?? undefined }
          : null,
        fileWideReady
      )
    : {
        base: values.length || 1,
        caption: `% of ${values.length.toLocaleString('en-GB')} rows`,
        uncoded: null,
      };
  const total = shown.base;
  const caption = loadFailed && !settled ? CODE_FRAME_FAILED_CAPTION : shown.caption;
  // Until the whole-file page arrives the preview rows must not pose as the file's counts.
  const uncoded = settled ? (shown.uncoded ?? blank) : 0;
  const codedMeta = columnMeta.find(item => String(item.name || '').trim() === apiColumn);
  const textColumn =
    String(textColumnProp || '').trim() || textColumnFromCodeColumn(apiColumn, codedMeta);
  const headTitle = `${title || textColumn} · ${codes.length} theme${
    codes.length === 1 ? '' : 's'
  }`;

  const toggle = (id: string, checked: boolean) => {
    setSelected(current => (checked ? [...current, id] : current.filter(item => item !== id)));
  };

  const edit = async (body: Record<string, unknown>): Promise<void> => {
    if (!datasetId) throw new Error('Open a dataset before editing the frame.');
    await flowJson(`/datasets/${datasetId}/open-end/frame`, {
      method: 'POST',
      body: JSON.stringify({ code_column: apiColumn, ...body }),
    });
    // The frame lives in the file's column metadata: the next review reads it fresh.
    if (queryClient) {
      void invalidateDatasetColumnReads(queryClient, datasetId);
    }
  };

  const startMergeSelected = () => {
    setError('');
    if (projectId) {
      const source = selected.length >= 2 ? selected[selected.length - 1] : selected[0];
      const into = selected.length >= 2 ? selected[0] : undefined;
      const sourceLabel = codes.find(row => row.id === source)?.label || source;
      const intoLabel = into ? codes.find(row => row.id === into)?.label || into : undefined;
      setMergeOpen({ source: sourceLabel, into: intoLabel });
      return;
    }
    const [into, ...rest] = selected;
    void rest
      .reduce(
        (chain, codeId) => chain.then(() => edit({ action: 'merge', code_id: codeId, into })),
        Promise.resolve()
      )
      .then(() => {
        setFrame(current => ({
          ...current,
          codes: current.codes.filter(code => !rest.includes(code.id)),
        }));
        setSelected([into]);
      })
      .catch(err => setError(err instanceof Error ? err.message : 'Merge failed'));
  };

  const applyMergePolarity = async (on: boolean) => {
    setMergePolarity(on);
    if (!on || !datasetId || busy) return;
    const pairs = polarityThemePairs(codes);
    if (!pairs.length) {
      setNote('No positive/negative theme pairs to merge.');
      return;
    }
    setBusy(true);
    setError('');
    setNote('');
    try {
      for (const pair of pairs) {
        await edit({
          action: 'merge',
          code_id: pair.negative.id,
          into: pair.positive.id,
        });
        await edit({
          action: 'rename',
          code_id: pair.positive.id,
          label: pair.stem,
        });
      }
      const dropped = new Set(pairs.map(pair => pair.negative.id));
      const renamed = new Map(pairs.map(pair => [pair.positive.id, pair.stem]));
      setFrame(current => ({
        ...current,
        codes: current.codes
          .filter(code => !dropped.has(code.id))
          .map(code =>
            renamed.has(code.id) ? { ...code, label: renamed.get(code.id) || code.label } : code
          ),
      }));
      setSelected([]);
      setNote(
        `Merged ${pairs.length} positive/negative pair${pairs.length === 1 ? '' : 's'} into one theme each.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Merge failed');
      setMergePolarity(false);
    } finally {
      setBusy(false);
    }
  };

  const lockTheme = async (code: CodeRow, lock: boolean) => {
    if (!datasetId || busy) return;
    setBusy(true);
    setError('');
    setNote('');
    try {
      const saved = await flowJson<{ locked_assignments?: Record<string, string[]> }>(
        `/datasets/${datasetId}/open-end/locks`,
        {
          method: 'POST',
          body: JSON.stringify({ code_column: apiColumn, theme: code.id, locked: lock }),
        }
      );
      if (queryClient) {
        void invalidateDatasetColumnReads(queryClient, datasetId);
      }
      setLocked(lockedThemeCounts(saved.locked_assignments));
      setNote(
        lock
          ? `${code.count} answers in “${code.label}” are locked. A re-run keeps them.`
          : `Answers in “${code.label}” can change on a re-run again.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not change the lock');
    } finally {
      setBusy(false);
    }
  };

  const percent = (count: number) => codeFrameShare(count, total, settled);
  const barWidth = (count: number) => (settled ? percent(count) : '0%');

  async function loadCurrentThemes(): Promise<CodeframeTheme[]> {
    if (!datasetId) return codes.map(row => ({ id: row.id, label: row.label }));
    try {
      const body = await flowJson<{
        document?: { codes?: CodeframeTheme[] };
      }>(
        `/datasets/${datasetId}/open-end/export-frame?code_column=${encodeURIComponent(apiColumn)}`
      );
      const stored = body.document?.codes;
      if (Array.isArray(stored) && stored.length) return stored;
    } catch {
      // Fall back to labels shown in the rail.
    }
    return codes.map(row => ({ id: row.id, label: row.label }));
  }

  async function onPickFile(file: File | null) {
    if (!file || !datasetId) return;
    setBusy(true);
    setError('');
    setNote('');
    try {
      const lower = file.name.toLowerCase();
      const isExcel = lower.endsWith('.xlsx') || lower.endsWith('.xlsm') || lower.endsWith('.xls');
      let content: string;
      if (isExcel) {
        const buffer = await file.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        let binary = '';
        for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]!);
        content = btoa(binary);
      } else if (typeof file.text === 'function') {
        content = await file.text();
      } else {
        // jsdom / older runtimes: read via arrayBuffer (TEN-148 C7 Keep pre-coded tests).
        content = new TextDecoder().decode(await file.arrayBuffer());
      }
      const parsed = await flowJson<CodeframeImportParsed>(
        `/datasets/${datasetId}/open-end/import-frame`,
        {
          method: 'POST',
          body: JSON.stringify({
            content,
            filename: file.name,
            apply: false,
          }),
        }
      );
      if (!Array.isArray(parsed.codes) || !parsed.codes.length) {
        throw new Error('No themes were found in that codeframe.');
      }
      setImportPreview({ filename: file.name, parsed });
    } catch (err) {
      setImportPreview(null);
      setError(err instanceof Error ? err.message : 'Could not read that codeframe');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function applyImport(mode: CodeframeImportMode) {
    if (!datasetId || !importPreview || busy) return;
    setImportMode(mode);
    setBusy(true);
    setError('');
    setNote('');
    try {
      const current = await loadCurrentThemes();
      const imported = importPreview.parsed.codes;
      const text = String(importPreview.parsed.source_text_column || '').trim() || textColumn;
      if (shouldUseImportFrameApply(mode)) {
        let jobId: string | null = null;
        for (;;) {
          const payload = keepPrecodedImportRequest({
            parsed: importPreview.parsed,
            current,
            textColumn: text,
            filename: importPreview.filename,
            jobId,
          });
          const result: {
            applied?: { done?: unknown; derived_dataset_id?: unknown; job_id?: unknown };
          } = await flowJson(`/datasets/${datasetId}/open-end/import-frame`, {
            method: 'POST',
            body: JSON.stringify(payload),
          });
          const applied = result.applied ?? {};
          if (applied.done) {
            const nextId = String(applied.derived_dataset_id || '');
            if (!nextId) throw new Error('The themes were saved but no new version came back.');
            setImportPreview(null);
            onApplied?.(nextId);
            return;
          }
          if (!applied.job_id) throw new Error('Coding stopped before it finished.');
          jobId = String(applied.job_id);
        }
      }
      const frame = codesForImportMode(mode, imported, current);
      const saved = await pollApply(datasetId, {
        text_column: text,
        codes: frame,
        use_model: false,
      });
      setImportPreview(null);
      onApplied?.(saved.datasetId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not apply that codeframe');
    } finally {
      setBusy(false);
    }
  }

  async function exportFrame() {
    if (!datasetId || busy) return;
    setBusy(true);
    setError('');
    setNote('');
    try {
      const body = await flowJson<{ document?: Record<string, unknown> }>(
        `/datasets/${datasetId}/open-end/export-frame?code_column=${encodeURIComponent(apiColumn)}`
      );
      const document = body.document;
      if (!document) throw new Error('That column has no saved codeframe');
      const blob = new Blob([JSON.stringify(document, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const anchor = window.document.createElement('a');
      anchor.href = url;
      anchor.download = `${textColumn || apiColumn}-codeframe.json`;
      anchor.click();
      URL.revokeObjectURL(url);
      setNote('Codeframe downloaded.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not export the codeframe');
    } finally {
      setBusy(false);
    }
  }

  const importSummary = importPreview
    ? codeframeImportSummary(
        importPreview.parsed,
        codes.map(row => ({ id: row.id, label: row.label }))
      )
    : '';

  return (
    <div className="code-frame">
      <div className="code-frame-head">
        <p className="flow-muted">
          Open end · coded · {codes.length} theme{codes.length === 1 ? '' : 's'}
        </p>
        <h2>{headTitle}</h2>
        {question && question !== title ? <p className="flow-muted">{question}</p> : null}
        <div className="code-frame-head-row">
          <div className="code-frame-head-actions">
            <Button
              type="button"
              className="code-frame-tool"
              disabled={!datasetId || busy}
              onClick={() => fileRef.current?.click()}
            >
              Import client codeframe
            </Button>
            <Button
              type="button"
              className="code-frame-tool"
              disabled={!datasetId || busy}
              onClick={() => void exportFrame()}
            >
              Export codeframe
            </Button>
            <Input
              ref={fileRef}
              className="sr-only"
              type="file"
              accept=".json,.csv,.tsv,.xlsx,.xlsm,application/json,text/csv,text/tab-separated-values,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              aria-label="Client codeframe file"
              onChange={event => void onPickFile(event.target.files?.[0] || null)}
            />
          </div>
        </div>
      </div>

      {importPreview ? (
        <div className="code-frame-import" aria-busy={busy}>
          <p className="code-frame-import-title">Import · {importPreview.filename}</p>
          <p className="code-frame-import-summary">{importSummary}</p>
          <div className="code-frame-import-modes">
            {CODEFRAME_IMPORT_MODES.map(mode => (
              <Button
                key={mode.id}
                type="button"
                className="code-frame-import-mode"
                data-active={importMode === mode.id ? true : undefined}
                disabled={busy}
                onClick={() => void applyImport(mode.id)}
              >
                {mode.label}
              </Button>
            ))}
          </div>
          <p className="code-frame-import-note">
            Excel, CSV or JSON: code, label, net — or a CSV of respondent id + codes from an outside
            coding service. Keep pre-coded answers applies those rows as they are. Apply the same
            frame to related open ends from Import.
          </p>
        </div>
      ) : null}

      <div className="code-frame-meta">
        <span>Code frame</span>
        {caption === CODE_FRAME_LOADING_CAPTION ? (
          <Loader size="sm" message="Loading shares" />
        ) : (
          <span>{caption}</span>
        )}
        {loadFailed && !settled ? (
          <Button type="button" onClick={() => setReloadKey(key => key + 1)}>
            Retry
          </Button>
        ) : null}
      </div>
      <div className="code-frame-list">
        {codes.map(code => {
          const checked = selected.includes(code.id);
          const open = openId === code.id;
          return (
            <div key={code.id} className={open ? 'code-frame-open' : undefined}>
              <div className={checked ? 'code-frame-row is-on' : 'code-frame-row'}>
                <Checkbox
                  checked={checked}
                  aria-label={code.label}
                  onCheckedChange={value => toggle(code.id, value === true)}
                />
                <Button
                  type="button"
                  className="code-frame-name"
                  onClick={() => setOpenId(open ? '' : code.id)}
                >
                  {open ? <span className="code-frame-caret">▾</span> : null}
                  {code.label}
                </Button>
                {locked[code.id] ? (
                  <span className="code-frame-locked">Locked {locked[code.id]}</span>
                ) : null}
                <span>{percent(code.count)}</span>
              </div>
              {open ? (
                <div className="code-frame-detail">
                  <div className="code-frame-track">
                    <i style={{ width: barWidth(code.count) }} />
                  </div>
                  {values
                    .map((value, index) => ({ value, text: texts[index] || '' }))
                    .filter(item => item.text.trim() && cellHasTheme(item.value, code))
                    .filter(
                      (item, index, list) =>
                        list.findIndex(other => other.text.trim() === item.text.trim()) === index
                    )
                    .slice(0, 2)
                    .map(item => (
                      <p key={item.text} className="code-frame-quote">
                        “{item.text.trim()}”
                      </p>
                    ))}
                  <div className="code-frame-actions">
                    <Button
                      type="button"
                      onClick={() => onFilter?.({ id: code.id, label: code.label })}
                    >
                      See all {code.count}
                    </Button>
                    <Button type="button" onClick={() => setRename(code.label)}>
                      Rename
                    </Button>
                    <Button type="button" onClick={() => setSplit({ left: '', right: '' })}>
                      Split
                    </Button>
                    {selected.length >= 2 ? (
                      <Button
                        type="button"
                        disabled={selected.length < 2 && !projectId}
                        onClick={startMergeSelected}
                      >
                        Merge
                      </Button>
                    ) : null}
                    {datasetId && code.count > 0 ? (
                      <Button
                        type="button"
                        disabled={busy}
                        onClick={() => void lockTheme(code, !locked[code.id])}
                      >
                        {locked[code.id] ? `Unlock all ${code.count}` : `Lock all ${code.count}`}
                      </Button>
                    ) : null}
                  </div>
                  {rename && openId === code.id ? (
                    <form
                      onSubmit={event => {
                        event.preventDefault();
                        setError('');
                        void edit({ action: 'rename', code_id: code.id, label: rename })
                          .then(() => {
                            setFrame(current => ({
                              ...current,
                              codes: current.codes.map(item =>
                                item.id === code.id ? { ...item, label: rename } : item
                              ),
                            }));
                            setRename('');
                          })
                          .catch(err =>
                            setError(err instanceof Error ? err.message : 'Rename failed')
                          );
                      }}
                    >
                      <Input
                        aria-label={`Rename ${code.label}`}
                        value={rename}
                        onChange={event => setRename(event.target.value)}
                      />
                      <Button type="submit">Save</Button>
                    </form>
                  ) : null}
                  {split && openId === code.id ? (
                    <form
                      onSubmit={event => {
                        event.preventDefault();
                        const left = split.left.trim();
                        const right = split.right.trim();
                        if (!left || !right) return;
                        setError('');
                        void edit({
                          action: 'split',
                          code_id: code.id,
                          parts: [
                            { id: left, label: left, keywords: [left.toLowerCase()] },
                            { id: right, label: right, keywords: [right.toLowerCase()] },
                          ],
                        })
                          .then(() => {
                            setFrame(current => ({
                              ...current,
                              codes: current.codes.flatMap(item =>
                                item.id === code.id
                                  ? [
                                      { id: left, label: left, count: item.count },
                                      { id: right, label: right, count: 0 },
                                    ]
                                  : [item]
                              ),
                            }));
                            setSplit(null);
                          })
                          .catch(err =>
                            setError(err instanceof Error ? err.message : 'Split failed')
                          );
                      }}
                    >
                      <Input
                        aria-label="First theme"
                        value={split.left}
                        onChange={event => setSplit({ ...split, left: event.target.value })}
                      />
                      <Input
                        aria-label="Second theme"
                        value={split.right}
                        onChange={event => setSplit({ ...split, right: event.target.value })}
                      />
                      <Button type="submit">Split</Button>
                    </form>
                  ) : null}
                </div>
              ) : null}
            </div>
          );
        })}
        {uncoded ? (
          <p className="code-frame-blank">
            <span>Not coded yet</span>
            <span>{uncoded.toLocaleString('en-GB')} · Review</span>
          </p>
        ) : null}
      </div>
      {error ? <p className="flow-error">{error}</p> : null}
      {note ? <p className="flow-muted">{note}</p> : null}
      {selected.length ? (
        <div className="code-frame-bar">
          <span>
            {selected.length} theme{selected.length === 1 ? '' : 's'} selected
          </span>
          <Button
            type="button"
            disabled={selected.length < 1 || (selected.length < 2 && !projectId)}
            onClick={startMergeSelected}
          >
            Merge
          </Button>
          <Button type="button" onClick={() => setSelected([])}>
            Clear
          </Button>
        </div>
      ) : null}
      <div className="code-frame-foot">
        <label className="code-frame-polarity">
          <Checkbox
            checked={mergePolarity}
            disabled={!datasetId || busy}
            onCheckedChange={value => void applyMergePolarity(value === true)}
            aria-label="Merge positive and negative"
          />
          <span>Merge positive and negative</span>
        </label>
        <Button type="button" onClick={() => onUseAsBanner?.()}>
          Use as banner
        </Button>
        <Button type="button" onClick={() => setNote('Recode another wave from Interviews.')}>
          Recode
        </Button>
        <Button type="button" disabled={!datasetId || busy} onClick={() => setTranslateOpen(true)}>
          Translate
        </Button>
        <Button type="button" disabled={!datasetId || busy} onClick={() => setBackCodeOpen(true)}>
          Back-code Other answers
        </Button>
      </div>
      {translateOpen ? (
        <TranslateOpenEndDialog
          datasetId={datasetId}
          textColumn={textColumn}
          questionLabel={question || title}
          open
          onOpenChange={setTranslateOpen}
          onApplied={nextId => {
            setTranslateOpen(false);
            onApplied?.(nextId);
          }}
        />
      ) : null}
      {backCodeOpen ? (
        <BackCodeDialog
          datasetId={datasetId}
          column={apiColumn}
          open
          onOpenChange={setBackCodeOpen}
          onApplied={nextId => {
            setBackCodeOpen(false);
            onApplied?.(nextId);
          }}
        />
      ) : null}
      {mergeOpen && projectId ? (
        <MergeCodeDialog
          open
          onOpenChange={open => {
            if (!open) setMergeOpen(null);
          }}
          projectId={projectId}
          sourceCode={mergeOpen.source}
          preferredInto={mergeOpen.into}
          datasetId={datasetId}
          codeColumn={apiColumn}
          onMerged={({ into }) => {
            setFrame(current => ({
              ...current,
              codes: current.codes.filter(
                code => code.label !== mergeOpen.source && code.id !== mergeOpen.source
              ),
            }));
            const kept = codes.find(row => row.label === into || row.id === into)?.id || into;
            setSelected([kept]);
            setMergeOpen(null);
            setNote(`Merged into “${into}”. Passage and person counts updated.`);
            setReloadKey(key => key + 1);
          }}
        />
      ) : null}
    </div>
  );
}
