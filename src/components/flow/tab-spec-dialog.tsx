'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ChoiceSelect } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/rest';
import { SETUP_FILE_ACCEPT } from '@/lib/accepted-upload-types';
import { flowJson } from '@/lib/flow-api';
import {
  TAB_SPEC_TOTAL_ONLY,
  tabSpecBuildLabel,
  tabSpecBuildableCount,
  tabSpecChangeLine,
  tabSpecChoices,
  tabSpecConfidenceLabel,
  tabSpecFileLine,
  tabSpecHeading,
  tabSpecIsMatched,
  tabSpecNotCarried,
  tabSpecOpenCount,
  tabSpecPickKey,
  tabSpecPickable,
  tabSpecPickerOptions,
  tabSpecPreviewRows,
  tabSpecReviewLabel,
  tabSpecRowReady,
  tabSpecStatusLabel,
  tabSpecSuggestedPicks,
  tabSpecSummaryLine,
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

/** Review step for one row: why it needs you, and a picker for each open piece. */
function TabSpecReview({
  row,
  report,
  picks,
  onPick,
  onUseSuggestion,
}: {
  row: TabSpecRow;
  report: TabSpecReport;
  picks: TabSpecPicks;
  onPick: (key: string, value: string) => void;
  onUseSuggestion: () => void;
}) {
  const open = tabSpecPickable(row);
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
  initialFile,
}: {
  datasetId?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onBuilt?: (result: TabSpecBuildResult) => void;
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

  const buildable = tabSpecBuildableCount(report, picks);
  const needs = tabSpecOpenCount(report, picks);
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
    setFileName(request.file?.name || saved?.filename || '');
    try {
      const body = request.file
        ? { filename: request.file.name, content_base64: await fileToBase64(request.file) }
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
    if (!datasetId || !report || buildable <= 0) return;
    setBuilding(true);
    setError('');
    try {
      const result = await flowJson<TabSpecBuildResult>(`/datasets/${datasetId}/tab-spec/build`, {
        method: 'POST',
        body: JSON.stringify({
          report: stripReport(report),
          choices: tabSpecChoices(report, picks),
        }),
      });
      onBuilt?.(result);
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not build those tables');
    } finally {
      setBuilding(false);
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
                  const ready = tabSpecRowReady(row, picks);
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
                        {ready && !matchedRow ? 'Picked' : tabSpecStatusLabel(row)}
                        {score && matchedRow ? (
                          <span className="tab-spec-confidence"> · {score}</span>
                        ) : null}
                      </span>
                    </div>
                  );
                })}
              </div>

              {reviewOnly
                ? rows.map(row => (
                    <TabSpecReview
                      key={`review-${row.index}`}
                      row={row}
                      report={report}
                      picks={picks}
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
              disabled={buildable <= 0 || building}
              onClick={() => void buildMatched()}
            >
              {building ? 'Building…' : tabSpecBuildLabel(buildable)}
            </Button>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
