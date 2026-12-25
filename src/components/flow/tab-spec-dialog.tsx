'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ChoiceSelect } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/rest';
import { Textarea } from '@/components/ui/textarea';
import './tab-spec-dialog.css';
import { SETUP_FILE_ACCEPT } from '@/lib/accepted-upload-types';
import { flowJson } from '@/lib/flow-api';
import {
  TAB_SPEC_TOTAL_ONLY,
  tabSpecBuildLabel,
  tabSpecBuildableCount,
  tabSpecChangeLine,
  tabSpecChoices,
  tabSpecCodeable,
  tabSpecConfidenceLabel,
  tabSpecFileLine,
  tabSpecHeading,
  tabSpecIsMatched,
  tabSpecIsRepeat,
  tabSpecLabelLines,
  tabSpecLabelsToApply,
  tabSpecNetNotes,
  tabSpecNotCarried,
  tabSpecOpenCount,
  tabSpecPickKey,
  tabSpecPickable,
  tabSpecPickerOptions,
  tabSpecPreviewRows,
  tabSpecPrimaryLabel,
  tabSpecRepeatLabel,
  tabSpecReviewLabel,
  tabSpecRowReady,
  tabSpecStatusLabel,
  tabSpecSuggestedPicks,
  tabSpecSummaryLine,
  tabSpecTypedCode,
  type TabSpecBuildResult,
  type TabSpecMatch,
  type TabSpecPicks,
  type TabSpecReport,
  type TabSpecRow,
  type TabSpecSavedPlan,
} from '@/lib/tab-spec-panel';

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const value = String(reader.result || '');
      const comma = value.indexOf(',');
      resolve(comma >= 0 ? value.slice(comma + 1) : value);
    };
    reader.onerror = () => reject(reader.error || new Error('Could not read that file.'));
    reader.readAsDataURL(file);
  });
}

/** The report without the long variable list, which the server can rebuild. */
function stripReport(report: TabSpecReport): TabSpecReport {
  const { variables: _variables, ...rest } = report;
  void _variables;
  return rest;
}

function liveSummary(report: TabSpecReport, buildable: number, needs: number): string {
  if (buildable <= 0) return tabSpecSummaryLine(report);
  if (buildable === (report.n_matched ?? 0) && needs === (report.n_needs_you ?? 0)) {
    return tabSpecSummaryLine(report);
  }
  return `${buildable} matched · ${needs} need you · stat tests, bases and nets taken from the spec`;
}

function TabSpecPicker({
  label,
  value,
  match,
  report,
  allowTotal,
  onChange,
}: {
  label: string;
  value: string;
  match: TabSpecMatch | undefined;
  report: TabSpecReport;
  allowTotal?: boolean;
  onChange: (value: string) => void;
}) {
  const options = tabSpecPickerOptions(report, match);
  const suggested = new Set((match?.candidates || []).map(item => item.column));
  const choices = [
    { value: '', label: 'Pick a question…' },
    ...(allowTotal ? [{ value: TAB_SPEC_TOTAL_ONLY, label: 'No columns (Total only)' }] : []),
    ...options.map(item => ({
      value: item.column,
      label:
        suggested.has(item.column) && item.confidence
          ? `${item.label || item.column} · ${tabSpecConfidenceLabel(item.confidence)}`
          : item.label || item.column,
    })),
  ];
  return (
    <div className="tab-spec-pick">
      <span>{label}</span>
      <ChoiceSelect
        className="tab-spec-select"
        aria-label={label}
        value={value}
        onValueChange={onChange}
        options={choices}
        searchable
      />
    </div>
  );
}

type CodeCheck = { ok?: boolean; readable?: string; error?: string; part?: string };

/**
 * A base or columns written as DP shorthand, e.g. `Q5(1,2) OR Q2(1-3)`. It is checked against
 * the file first, says what it reads as in words, and is only used once it reads.
 */
function TabSpecCodeField({
  datasetId,
  kind,
  label,
  value,
  onChange,
}: {
  datasetId?: string;
  kind: 'base' | 'columns';
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const [text, setText] = useState(value);
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<CodeCheck | null>(null);

  async function check() {
    const code = text.trim();
    if (!datasetId || !code) return;
    setChecking(true);
    try {
      const next = await flowJson<CodeCheck>(`/datasets/${datasetId}/tab-spec/code`, {
        method: 'POST',
        body: JSON.stringify({ code, kind }),
      });
      setResult(next);
      onChange(next.ok ? code : '');
    } catch (err) {
      setResult({
        ok: false,
        error: err instanceof Error ? err.message : 'Could not check that code',
      });
      onChange('');
    } finally {
      setChecking(false);
    }
  }

  const multiline = kind === 'columns';
  function onFieldChange(next: string) {
    setText(next);
    setResult(null);
    if (value) onChange('');
  }
  return (
    <div className={`tab-spec-pick tab-spec-code${multiline ? ' tab-spec-code-banner' : ''}`}>
      <span>{label}</span>
      {multiline ? (
        <Textarea
          aria-label={label}
          value={text}
          rows={4}
          placeholder={'Total\nMale: Gender = Male\nFemale: Gender = Female\nUK: Region = North'}
          onChange={event => onFieldChange(event.target.value)}
        />
      ) : (
        <Input
          aria-label={label}
          value={text}
          placeholder="Region(1,2) OR Age >= 35"
          onChange={event => onFieldChange(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter') {
              event.preventDefault();
              void check();
            }
          }}
        />
      )}
      <Button
        type="button"
        className="tab-spec-choose"
        disabled={!text.trim() || checking}
        onClick={() => void check()}
      >
        {checking ? 'Checking…' : 'Check code'}
      </Button>
      {result ? (
        <p
          className={result.ok ? 'tab-spec-code-ok' : 'tab-spec-reason'}
          role={result.ok ? 'status' : 'alert'}
        >
          {result.ok ? `Reads as: ${result.readable}` : result.error}
        </p>
      ) : null}
    </div>
  );
}

/** Review step for one row: why it needs you, and a picker for each open piece. */
function TabSpecReview({
  row,
  report,
  picks,
  datasetId,
  onPick,
  onUseSuggestion,
}: {
  datasetId?: string;
  row: TabSpecRow;
  report: TabSpecReport;
  picks: TabSpecPicks;
  onPick: (key: string, value: string) => void;
  onUseSuggestion: () => void;
}) {
  const open = tabSpecPickable(row);
  const codeable = tabSpecCodeable(row);
  const typed = tabSpecTypedCode(row, picks);
  const suggestions = tabSpecSuggestedPicks(row);
  const reasons = [row.refusal, ...(row.warnings || [])].filter(
    (item, position, all) =>
      item?.reason && all.findIndex(other => other?.reason === item.reason) === position
  );
  return (
    <div className="tab-spec-review">
      <p className="tab-spec-reason">
        <strong>{row.title}</strong>
        {reasons.map(item => (
          <span key={item?.reason}>
            {' '}
            {item?.reason}
            {item?.raw ? ` (“${item.raw}”)` : ''}
          </span>
        ))}
      </p>
      {open.stub.map(position => {
        const match = (row.stub_matches || [])[position];
        return (
          <TabSpecPicker
            key={`stub-${position}`}
            label={match?.text ? `Question for “${match.text}”` : 'Question'}
            value={picks[tabSpecPickKey(row.index, 'stub', position)] || ''}
            match={match}
            report={report}
            onChange={value => onPick(tabSpecPickKey(row.index, 'stub', position), value)}
          />
        );
      })}
      {open.banner.map(position => {
        const match = (row.banner_matches || [])[position];
        return (
          <TabSpecPicker
            key={`banner-${position}`}
            label={match?.text ? `Columns for “${match.text}”` : 'Columns'}
            value={picks[tabSpecPickKey(row.index, 'banner', position)] || ''}
            match={match}
            report={report}
            allowTotal
            onChange={value => onPick(tabSpecPickKey(row.index, 'banner', position), value)}
          />
        );
      })}
      {codeable.base ? (
        <TabSpecCodeField
          datasetId={datasetId}
          kind="base"
          label="Base as code"
          value={typed.base_text || ''}
          onChange={value => onPick(tabSpecPickKey(row.index, 'base_code', 0), value)}
        />
      ) : null}
      {codeable.banner ? (
        <TabSpecCodeField
          datasetId={datasetId}
          kind="columns"
          label="Columns as code"
          value={typed.banner_text || ''}
          onChange={value => onPick(tabSpecPickKey(row.index, 'banner_code', 0), value)}
        />
      ) : null}
      {Object.keys(suggestions).length ? (
        <Button type="button" className="tab-spec-choose" onClick={onUseSuggestion}>
          Use the suggestion
        </Button>
      ) : null}
    </div>
  );
}

/** Paper 10h · Tables → Build from a spec. Upload a tab plan and save matched tables. */
export function TabSpecDialog({
  datasetId,
  open,
  onOpenChange,
  onBuilt,
  onLabelsApplied,
  initialFile,
}: {
  datasetId?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onBuilt?: (result: TabSpecBuildResult) => void;
  /**
   * Labels in a setup file are saved as a new version of the file. The screen that owns the
   * project makes that version the open one. Without this, the labels are not offered.
   */
  onLabelsApplied?: (
    nextDatasetId: string,
    previousDatasetId: string,
    count: number
  ) => Promise<void> | void;
  /** A file already chosen elsewhere (a setup file dropped on Sources). Read as soon as the dialog opens. */
  initialFile?: File | null;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [building, setBuilding] = useState(false);
  const [error, setError] = useState('');
  const [fileName, setFileName] = useState('');
  const [report, setReport] = useState<TabSpecReport | null>(null);
  const [reviewOnly, setReviewOnly] = useState(false);
  const [picks, setPicks] = useState<TabSpecPicks>({});
  const [saved, setSaved] = useState<TabSpecSavedPlan | null>(null);
  const [planFile, setPlanFile] = useState<{ name: string; content: string } | null>(null);
  const [useLabels, setUseLabels] = useState(true);
  const [exportBook, setExportBook] = useState(false);
  const [progress, setProgress] = useState('');
  const [bannerCode, setBannerCode] = useState('');

  const buildable = tabSpecBuildableCount(report, picks);
  const needs = tabSpecOpenCount(report, picks);
  const labelCount = onLabelsApplied ? tabSpecLabelsToApply(report) : 0;
  const applyLabels = labelCount > 0 && useLabels && Boolean(planFile);
  const labelsOnly = applyLabels && (report?.n_tables ?? 0) === 0;
  const canBuild = buildable > 0 || labelsOnly;
  const rows = tabSpecPreviewRows(report, {
    reviewOnly,
    limit: reviewOnly ? 40 : 8,
  });

  useEffect(() => {
    if (!open || !datasetId) return;
    let cancelled = false;
    flowJson<{ saved_plan?: TabSpecSavedPlan | null }>(`/datasets/${datasetId}/tab-spec/saved`)
      .then(result => {
        if (!cancelled) setSaved(result?.saved_plan ?? null);
      })
      .catch(() => {
        if (!cancelled) setSaved(null);
      });
    return () => {
      cancelled = true;
    };
  }, [open, datasetId]);

  async function readPlan(request: { file?: File; useSaved?: boolean }) {
    if (!datasetId) return;
    setBusy(true);
    setError('');
    setReviewOnly(false);
    setReport(null);
    setPicks({});
    setBannerCode('');
    setPlanFile(null);
    setUseLabels(true);
    setFileName(request.file?.name || saved?.filename || '');
    try {
      const content = request.file ? await fileToBase64(request.file) : '';
      if (request.file) setPlanFile({ name: request.file.name, content });
      const body = request.file
        ? { filename: request.file.name, content_base64: content }
        : { use_saved: true };
      const next = await flowJson<TabSpecReport>(`/datasets/${datasetId}/tab-spec/parse`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      setReport(next);
      // Rows that need a person open straight into the review step.
      if ((next.n_needs_you ?? 0) > 0 && (next.n_matched ?? 0) === 0) setReviewOnly(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read that tab plan');
    } finally {
      setBusy(false);
    }
  }

  const readInitial = useRef<File | null>(null);
  useEffect(() => {
    if (!open || !datasetId || !initialFile || readInitial.current === initialFile) return;
    readInitial.current = initialFile;
    void readPlan({ file: initialFile });
    // readPlan only reads state setters and the dataset id.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, datasetId, initialFile]);

  async function onFile(file: File | undefined) {
    if (!file) return;
    await readPlan({ file });
  }

  async function buildMatched() {
    if (!datasetId || !report || !canBuild) return;
    setBuilding(true);
    setError('');
    try {
      // Labels first: they are a new version of the file, and the tables are saved on it.
      let targetId = datasetId;
      if (applyLabels && planFile && onLabelsApplied) {
        const saved = await flowJson<{ dataset_id?: string }>(
          `/datasets/${datasetId}/tab-spec/labels`,
          {
            method: 'POST',
            body: JSON.stringify({
              filename: planFile.name,
              content_base64: planFile.content,
              apply: true,
            }),
          }
        );
        const nextId = String(saved.dataset_id || '');
        if (!nextId || nextId === datasetId)
          throw new Error('Labels were not saved as a new version.');
        await onLabelsApplied(nextId, datasetId, labelCount);
        targetId = nextId;
      }
      if (labelsOnly) {
        onBuilt?.({ ok: true, n_built: 0, n_skipped: 0, n_repeats: 0, labels_applied: labelCount });
        onOpenChange(false);
        return;
      }
      const result = await flowJson<TabSpecBuildResult>(`/datasets/${targetId}/tab-spec/build`, {
        method: 'POST',
        body: JSON.stringify({
          report: stripReport(report),
          choices: (() => {
            const next = tabSpecChoices(report, picks);
            const code = bannerCode.trim();
            if (!code) return next;
            for (const row of report?.tables || []) {
              next[String(row.index)] = { ...(next[String(row.index)] || {}), banner_text: code };
            }
            return next;
          })(),
        }),
      });
      let bookFile = '';
      const bookFiles: string[] = [];
      const builtIds = (result.built || []).map(item => String(item.spec_id || '')).filter(Boolean);
      if (exportBook && builtIds.length) {
        try {
          // One book from these tables, then Excel + Word + PowerPoint (TEN-156 C6).
          const { bannerBookFileStem } = await import('@/components/flow/export-dialog');
          const { flowJson } = await import('@/lib/flow-api');
          const { exportBannerBookAndDownload } = await import('@/lib/banner-book-job');
          const stem = bannerBookFileStem(
            planFile?.name?.replace(/\.[^.]+$/, '') || report.filename
          );
          setProgress('Preparing the banner book');
          const saved = await flowJson<{ book?: { id?: string } }>(
            `/datasets/${targetId}/banner-books`,
            {
              method: 'POST',
              body: JSON.stringify({ name: 'Banner book', spec_ids: builtIds }),
            }
          );
          const bookId = String(saved.book?.id || '').trim();
          if (!bookId) throw new Error('The banner book did not build. Try again.');
          const body = { target_dataset_id: targetId, mapping: {} };
          for (const format of ['xlsx', 'docx', 'pptx'] as const) {
            setProgress(
              format === 'xlsx'
                ? 'Building Excel…'
                : format === 'docx'
                  ? 'Building Word…'
                  : 'Building PowerPoint…'
            );
            const ready = await exportBannerBookAndDownload(targetId, bookId, stem, body, {
              onProgress: setProgress,
              format,
            });
            bookFiles.push(ready.filename);
            if (format === 'xlsx') bookFile = ready.filename;
          }
        } catch (err) {
          // The tables are saved; say the book did not build rather than losing them.
          setError(
            `The tables were built, but the banner book was not: ${
              err instanceof Error ? err.message : 'try again from Export'
            }`
          );
        }
      }
      onBuilt?.({
        ...result,
        ...(applyLabels ? { labels_applied: labelCount } : {}),
        ...(bookFile ? { banner_book_file: bookFile } : {}),
        ...(bookFiles.length ? { banner_book_files: bookFiles } : {}),
      });
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not build those tables');
    } finally {
      setBuilding(false);
      setProgress('');
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={next => {
        if (!next) {
          setReport(null);
          setError('');
          setFileName('');
          setReviewOnly(false);
          setPicks({});
          setPlanFile(null);
          setExportBook(false);
        }
        onOpenChange(next);
      }}
    >
      <DialogContent className="tab-spec-dialog flow-modal" aria-describedby="tab-spec-summary">
        <div className="flow-modal-head">
          <DialogTitle className="tab-spec-eyebrow">{tabSpecHeading(report).eyebrow}</DialogTitle>
          <div className="tab-spec-title">{tabSpecHeading(report).title}</div>
        </div>

        <Input
          ref={fileRef}
          type="file"
          accept={`.xlsx,.xlsm,.xls,.csv,.tsv,.docx,${SETUP_FILE_ACCEPT}`}
          className="hidden"
          disabled={busy || building}
          onChange={e => void onFile(e.target.files?.[0])}
        />

        <div className="flow-modal-body">
          {!report && !busy ? (
            <div className="tab-spec-file">
              <span>
                {fileName ||
                  'Choose an Excel or Word tab plan, or a WinCross, Quantum or SPSS file'}
              </span>
              <Button
                type="button"
                className="tab-spec-choose"
                disabled={!datasetId || busy}
                onClick={() => fileRef.current?.click()}
              >
                Choose file
              </Button>
            </div>
          ) : null}

          {!report && !busy && saved ? (
            <div className="tab-spec-file">
              <span>
                Saved plan · {saved.filename || 'tab plan'}
                {saved.n_tables
                  ? ` · ${saved.n_tables} ${saved.n_tables === 1 ? 'table' : 'tables'}`
                  : ''}
              </span>
              <Button
                type="button"
                className="tab-spec-choose"
                disabled={!datasetId || busy}
                onClick={() => void readPlan({ useSaved: true })}
              >
                Re-run saved plan
              </Button>
            </div>
          ) : null}

          {busy ? (
            <div className="tab-spec-list" aria-busy="true">
              <Skeleton className="tab-spec-skeleton" />
              <Skeleton className="tab-spec-skeleton" />
              <Skeleton className="tab-spec-skeleton short" />
            </div>
          ) : null}

          {!busy && error ? <p className="flow-error">{error}</p> : null}

          {!busy && report ? (
            <>
              <div className="tab-spec-file">
                <span>{report.filename || fileName || 'Tab plan'}</span>
                <span className="tab-spec-file-meta">{tabSpecFileLine(report)}</span>
              </div>

              <div className="tab-spec-section-label">What Tensr read</div>
              <div className="tab-spec-list" role="table" aria-label="Tables from the spec">
                <div className="tab-spec-row head" role="row">
                  <span role="columnheader">#</span>
                  <span role="columnheader">Table</span>
                  <span role="columnheader">Banner</span>
                  <span role="columnheader">Status</span>
                </div>
                {rows.map(row => {
                  const repeat = tabSpecIsRepeat(row);
                  const ready = repeat || tabSpecRowReady(row, picks);
                  const matchedRow = tabSpecIsMatched(row);
                  const score = tabSpecConfidenceLabel(row.confidence);
                  return (
                    <div key={row.index} className="tab-spec-row" role="row">
                      <span role="cell">{row.index}</span>
                      <span role="cell">{row.title}</span>
                      <span role="cell">{row.banner_label || '—'}</span>
                      <span
                        role="cell"
                        className={ready ? 'tab-spec-status ok' : 'tab-spec-status warn'}
                      >
                        {repeat
                          ? tabSpecRepeatLabel(row)
                          : ready && !matchedRow
                            ? 'Picked'
                            : tabSpecStatusLabel(row)}
                        {score && matchedRow && !repeat ? (
                          <span className="tab-spec-confidence"> · {score}</span>
                        ) : null}
                      </span>
                    </div>
                  );
                })}
              </div>

              <TabSpecCodeField
                datasetId={datasetId}
                kind="columns"
                label="Banner as code"
                value={bannerCode}
                onChange={setBannerCode}
              />

              {reviewOnly
                ? rows.map(row => (
                    <TabSpecReview
                      key={`review-${row.index}`}
                      row={row}
                      report={report}
                      picks={picks}
                      datasetId={datasetId}
                      onPick={(key, value) =>
                        setPicks(current => {
                          const next = { ...current };
                          if (value) next[key] = value;
                          else delete next[key];
                          return next;
                        })
                      }
                      onUseSuggestion={() =>
                        setPicks(current => ({ ...current, ...tabSpecSuggestedPicks(row) }))
                      }
                    />
                  ))
                : null}

              {tabSpecNotCarried(report).length ? (
                <div className="tab-spec-not-carried" role="note">
                  <strong>Not carried across</strong>
                  {tabSpecNotCarried(report).map((line, position) => (
                    <span key={`${position}-${line}`}>{line}</span>
                  ))}
                </div>
              ) : null}

              {labelCount > 0 ? (
                <div className="tab-spec-labels" role="note">
                  <strong>Labels in the file</strong>
                  {tabSpecLabelLines(report).map((line, position) => (
                    <span key={`${position}-${line}`}>{line}</span>
                  ))}
                  <label className="tab-spec-labels-use">
                    <Checkbox
                      checked={useLabels}
                      disabled={building}
                      onCheckedChange={checked => setUseLabels(checked === true)}
                    />
                    <span>
                      Use these labels. This saves a new version of the file; answer codes in the
                      data do not change.
                    </span>
                  </label>
                </div>
              ) : null}

              {tabSpecNetNotes(report).length ? (
                <div className="tab-spec-not-carried" role="note">
                  <strong>Nets not added</strong>
                  {tabSpecNetNotes(report).map((line, position) => (
                    <span key={`${position}-${line}`}>{line}</span>
                  ))}
                </div>
              ) : null}

              {(report.ignored_columns || []).length ? (
                <p className="tab-spec-reason">
                  Not read from the plan: {(report.ignored_columns || []).join(', ')}.
                </p>
              ) : null}

              {(report.changes || []).length ? (
                <>
                  <div className="tab-spec-section-label">What changed since the saved plan</div>
                  <ul className="tab-spec-changes">
                    {(report.changes || []).map((change, position) => (
                      <li key={`${change.kind}-${change.title}-${position}`}>
                        {tabSpecChangeLine(change)}
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}

              <p id="tab-spec-summary" className="tab-spec-summary">
                {liveSummary(report, buildable, needs)}
              </p>

              {buildable > 0 ? (
                <label className="tab-spec-labels-use">
                  <Checkbox
                    checked={exportBook}
                    disabled={building}
                    onCheckedChange={checked => setExportBook(checked === true)}
                  />
                  <span>Also export Excel, Word and PowerPoint from these tables</span>
                </label>
              ) : null}
              {building && progress ? (
                <p className="tab-spec-reason" role="status">
                  {progress}
                </p>
              ) : null}
            </>
          ) : null}
        </div>

        {!busy && report ? (
          <div className="tab-spec-actions flow-modal-foot">
            <Button
              type="button"
              className="tab-spec-secondary"
              disabled={needs <= 0 || building}
              onClick={() => setReviewOnly(current => !current)}
            >
              {reviewOnly ? 'Show all' : tabSpecReviewLabel(needs)}
            </Button>
            <Button
              type="button"
              className="tab-spec-primary"
              disabled={!canBuild || building}
              onClick={() => void buildMatched()}
            >
              {building ? 'Building…' : tabSpecPrimaryLabel(buildable, labelsOnly)}
            </Button>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
