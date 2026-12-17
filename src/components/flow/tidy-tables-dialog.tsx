'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { flowJson } from '@/lib/flow-api';
import {
  DEFAULT_TIDY_CRITERIA,
  TIDY_LEVEL_PRESETS,
  type TidyCriteria,
  type TidyDecision,
  type TidyMode,
  type TidyScanResult,
  alphaFromLevelPercent,
  isPresetAlpha,
  levelPercentFromAlpha,
  mergeTidyScan,
  tidyActionIds,
  tidyConfirmLabel,
  tidyInterestingRowLabel,
  tidyInterestingTables,
  tidyNeedsRebuildCount,
  tidyNeedsRebuildNote,
  tidyProgressNote,
  tidyReasonRows,
  tidyScanBody,
  tidyScopeNote,
} from '@/lib/tidy-tables';
import '@/components/flow/tidy-tables-dialog.css';

const MAX_SCAN_ROUNDS = 200;

const MODES: { value: TidyMode; label: string; warn?: boolean }[] = [
  { value: 'park', label: 'Move to "Parked"' },
  { value: 'hide', label: 'Hide from report' },
  { value: 'delete', label: 'Delete', warn: true },
];

/** Tables screen overlay for parking, hiding, or deleting dull/broken tables (Paper 9b). */
export function TidyTablesDialog({
  datasetId,
  open,
  onOpenChange,
  onApplied,
}: {
  datasetId?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onApplied?: () => void;
}) {
  const [criteria, setCriteria] = useState<TidyCriteria>(DEFAULT_TIDY_CRITERIA);
  const [scan, setScan] = useState<TidyScanResult | null>(null);
  const [scanning, setScanning] = useState(false);
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [customLevel, setCustomLevel] = useState('');
  const scanGen = useRef(0);

  // Re-scan when the dialog opens or when the level / base threshold / hide flag changes.
  useEffect(() => {
    if (!open || !datasetId) return;
    const mine = ++scanGen.current;
    let live = true;
    setBusy(true);
    setScanning(true);
    setError('');
    setReview(false);
    setScan(null);
    void (async () => {
      let merged: TidyScanResult | null = null;
      let offset = 0;
      try {
        for (let round = 0; round < MAX_SCAN_ROUNDS; round += 1) {
          if (!live || mine !== scanGen.current) return;
          const result = await flowJson<TidyScanResult>(`/datasets/${datasetId}/tables/prune`, {
            method: 'POST',
            body: tidyScanBody(criteria, true, { offset }),
          });
          if (!live || mine !== scanGen.current) return;
          merged = mergeTidyScan(merged, result);
          setScan(merged);
          const next = result.next_offset;
          if (typeof next !== 'number' || next <= offset) break;
          offset = next;
        }
      } catch (err) {
        if (!live || mine !== scanGen.current) return;
        setError(err instanceof Error ? err.message : 'Could not scan tables');
      } finally {
        if (live && mine === scanGen.current) {
          setBusy(false);
          setScanning(false);
        }
      }
    })();
    return () => {
      live = false;
    };
    // criteria fields that change what is judged — not the Then mode.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mode is apply-only
  }, [open, datasetId, criteria.alpha, criteria.minBase, criteria.hideSmallBase]);

  useEffect(() => {
    if (!open) {
      setCriteria(DEFAULT_TIDY_CRITERIA);
      setCustomLevel('');
    }
  }, [open]);

  function chooseMode(mode: TidyMode) {
    setCriteria(current => ({ ...current, mode }));
  }

  function chooseLevel(alpha: number) {
    setCustomLevel('');
    setCriteria(current => ({ ...current, alpha }));
  }

  function applyCustomLevel() {
    const pct = Number(customLevel);
    if (!Number.isFinite(pct) || pct < 50 || pct > 99.9) {
      setError('Enter a confidence between 50 and 99.9.');
      return;
    }
    setError('');
    setCriteria(current => ({ ...current, alpha: alphaFromLevelPercent(pct) }));
  }

  async function apply() {
    if (!datasetId || busy) return;
    setBusy(true);
    setError('');
    try {
      await flowJson<TidyScanResult>(`/datasets/${datasetId}/tables/prune`, {
        method: 'POST',
        body: tidyScanBody(criteria, false, { specIds: tidyActionIds(scan) }),
      });
      onOpenChange(false);
      onApplied?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not tidy tables');
    } finally {
      setBusy(false);
    }
  }

  const rows = tidyReasonRows(scan, criteria);
  const nTables = scan?.n_tables_total ?? scan?.n_tables ?? 0;
  const nPruned = scan?.n_pruned ?? 0;
  const nNeedsRebuild = tidyNeedsRebuildCount(scan);
  const rebuildNote = tidyNeedsRebuildNote(nNeedsRebuild);
  const checkedSoFar = Math.max(0, nTables - (scan?.n_unchecked ?? 0));
  const scopeNote = scanning ? tidyProgressNote(nTables, checkedSoFar) : tidyScopeNote(scan);
  const decisions = (scan?.decisions || []).filter((item): item is TidyDecision =>
    Boolean(item && item.action && item.action !== 'keep')
  );
  const confirm = tidyConfirmLabel(scan, criteria.mode);
  const interesting = tidyInterestingTables(scan);
  const levelPct = levelPercentFromAlpha(criteria.alpha);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="tidy-dialog flow-modal" aria-describedby="tidy-tables-copy">
        <div className="tidy-dialog-head flow-modal-head">
          <DialogTitle className="tidy-dialog-title">Tidy tables</DialogTitle>
          <span className="tidy-dialog-count">
            {busy && !scan ? '…' : `${nTables} ${nTables === 1 ? 'table' : 'tables'}`}
          </span>
        </div>
        <div className="flow-modal-body">
          <DialogDescription id="tidy-tables-copy" className="tidy-dialog-copy">
            Find tables that aren&apos;t worth keeping. Nothing is deleted until you choose.
          </DialogDescription>

          <div className="tidy-dialog-criteria" role="group" aria-label="Significance level">
            <span className="tidy-dialog-criteria-label">Level</span>
            <div className="tidy-dialog-modes">
              {TIDY_LEVEL_PRESETS.map(preset => (
                <Button
                  key={preset.label}
                  type="button"
                  className="tidy-dialog-mode"
                  data-active={Math.abs(criteria.alpha - preset.alpha) < 1e-12}
                  aria-pressed={Math.abs(criteria.alpha - preset.alpha) < 1e-12}
                  disabled={scanning}
                  onClick={() => chooseLevel(preset.alpha)}
                >
                  {preset.label}
                </Button>
              ))}
              <Button
                type="button"
                className="tidy-dialog-mode"
                data-active={!isPresetAlpha(criteria.alpha)}
                aria-pressed={!isPresetAlpha(criteria.alpha)}
                disabled={scanning}
                onClick={() => {
                  if (!customLevel) setCustomLevel(String(levelPct));
                }}
              >
                Custom
              </Button>
            </div>
            {!isPresetAlpha(criteria.alpha) || customLevel ? (
              <div className="tidy-dialog-custom-level">
                <Input
                  type="number"
                  min={50}
                  max={99.9}
                  step={0.1}
                  value={customLevel || String(levelPct)}
                  aria-label="Custom confidence percent"
                  onChange={event => setCustomLevel(event.target.value)}
                  onBlur={() => applyCustomLevel()}
                  onKeyDown={event => {
                    if (event.key === 'Enter') applyCustomLevel();
                  }}
                />
                <span>%</span>
              </div>
            ) : null}
          </div>

          <div className="tidy-dialog-criteria" role="group" aria-label="Base threshold">
            <span className="tidy-dialog-criteria-label">Base under</span>
            <Input
              type="number"
              min={0}
              step={1}
              className="tidy-dialog-base-input"
              value={criteria.minBase}
              aria-label="Minimum column base"
              disabled={scanning}
              onChange={event => {
                const next = Math.max(0, Math.floor(Number(event.target.value) || 0));
                setCriteria(current => ({ ...current, minBase: next }));
              }}
            />
          </div>

          <label className="tidy-dialog-hide-small">
            <Checkbox
              checked={criteria.hideSmallBase}
              disabled={scanning}
              onCheckedChange={checked =>
                setCriteria(current => ({ ...current, hideSmallBase: Boolean(checked) }))
              }
              aria-label="Hide small-base charts and tables"
            />
            <span>Hide small-base charts and tables</span>
          </label>

          <div className="tidy-dialog-reasons" aria-busy={busy}>
            {(error && !scan ? [] : rows).map(row => (
              <div
                key={row.reason}
                className="tidy-dialog-reason"
                data-warn={row.reason === 'broken' && row.count > 0 ? 'true' : undefined}
                data-info={row.reason === 'no_comparison' ? 'true' : undefined}
              >
                <span>{row.label}</span>
                <span className="tidy-dialog-reason-n">{row.count}</span>
              </div>
            ))}
            {interesting.length ? (
              <div className="tidy-dialog-reason tidy-dialog-reason-interesting">
                <span>{tidyInterestingRowLabel(criteria)}</span>
                <span className="tidy-dialog-reason-n">{interesting.length}</span>
              </div>
            ) : null}
            {scopeNote ? <p className="tidy-dialog-rebuild-note">{scopeNote}</p> : null}
            {rebuildNote ? <p className="tidy-dialog-rebuild-note">{rebuildNote}</p> : null}
          </div>

          {interesting.length ? (
            <div className="tidy-dialog-interesting" role="region" aria-label="Interesting tables">
              <div className="tidy-dialog-interesting-head">
                <span>Interesting tables, most differences first</span>
                <span>Differences</span>
              </div>
              <ul className="tidy-dialog-interesting-list">
                {interesting.map(item => (
                  <li key={String(item.id || item.label)} title={item.detail}>
                    <span>{item.label || item.id}</span>
                    <span className="tidy-dialog-interesting-n">{item.n_significant ?? 0}</span>
                  </li>
                ))}
              </ul>
              <p className="tidy-dialog-rebuild-note">
                Tables on a base too small to trust, broken or waiting for a rebuild are left out.
              </p>
            </div>
          ) : null}

          <div className="tidy-dialog-then">
            <span>Then</span>
            <div className="tidy-dialog-modes" role="group" aria-label="What to do">
              {MODES.map(mode => (
                <Button
                  key={mode.value}
                  type="button"
                  className="tidy-dialog-mode"
                  data-active={criteria.mode === mode.value}
                  data-warn={mode.warn ? 'true' : undefined}
                  aria-pressed={criteria.mode === mode.value}
                  disabled={busy && !scanning}
                  onClick={() => chooseMode(mode.value)}
                >
                  {mode.label}
                </Button>
              ))}
            </div>
          </div>

          {review ? (
            <ul className="tidy-dialog-list">
              {decisions.length ? (
                decisions.map(item => (
                  <li key={String(item.id || item.label)}>
                    <span>{item.label || item.id || 'Table'}</span>
                    <span className="tidy-dialog-list-reason">{item.detail || item.reason}</span>
                  </li>
                ))
              ) : (
                <li className="tidy-dialog-empty">Nothing matches these checks.</li>
              )}
            </ul>
          ) : null}

          {error ? <p className="tidy-dialog-error">{error}</p> : null}
        </div>

        <div className="tidy-dialog-foot flow-modal-foot">
          <Button
            type="button"
            className="tidy-dialog-secondary"
            onClick={() => setReview(current => !current)}
          >
            {review ? 'Hide list' : 'Review list first'}
          </Button>
          <Button
            type="button"
            className="tidy-dialog-primary"
            disabled={busy || nPruned < 1}
            onClick={() => void apply()}
          >
            {busy && !scanning ? 'Working…' : confirm}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
