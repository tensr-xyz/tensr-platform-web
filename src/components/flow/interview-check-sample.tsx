'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { flowJson } from '@/lib/flow-api';
import './interview-check-sample.css';

export type CheckPassage = {
  passage_key?: string;
  source_id?: string;
  passage_id?: string;
  interview_label?: string;
  text?: string;
  start?: string;
  ai_codes?: string[];
  confidence?: number | null;
  low_confidence?: boolean;
  hand_codes?: string[] | null;
  decision?: string | null;
};

export type CheckSamplePayload = {
  sample_id?: string;
  seed?: number;
  fraction?: number;
  sample_size?: number;
  universe_size?: number;
  note?: string;
  passages?: CheckPassage[];
};

export type AgreementPayload = {
  sample_id?: string;
  checked_count?: number;
  sample_size?: number;
  kappa?: number | null;
  exact_match_pct?: number | null;
  band?: string | null;
  summary?: string;
  by_code?: Array<{
    label?: string;
    kappa?: number | null;
    checked?: number;
    note?: string | null;
  }>;
};

function confidenceLabel(confidence: number | null | undefined): string {
  if (confidence == null || Number.isNaN(confidence)) return '';
  const low = confidence < 0.6 ? ' (low)' : '';
  return ` · confidence ${confidence.toFixed(2)}${low}`;
}

/**
 * I8 · Interviews · Check 10% — seeded sample with agreement % and Cohen's κ.
 * Fits into the Interviews main pane (toolbar toggle), not a new page.
 */
export function InterviewCheckSample({
  projectId,
  open,
  onClose,
  onOpenPassage,
}: {
  projectId: string;
  open: boolean;
  onClose?: () => void;
  onOpenPassage?: (sourceId: string, passageId: string) => void;
}) {
  const [sample, setSample] = useState<CheckSamplePayload | null>(null);
  const [agreement, setAgreement] = useState<AgreementPayload | null>(null);
  const [index, setIndex] = useState(0);
  const [editing, setEditing] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    (seed?: number) => {
      if (!projectId) return;
      setError('');
      setBusy(true);
      void flowJson<CheckSamplePayload>(`/api/projects/${projectId}/interview-check-sample`, {
        method: 'POST',
        body: JSON.stringify({ fraction: 0.1, seed: seed ?? 10 }),
      })
        .then(page => {
          setSample(page);
          setIndex(0);
          setEditing(false);
          setAgreement({
            checked_count: 0,
            sample_size: page.sample_size,
            kappa: null,
            exact_match_pct: null,
            summary: 'Hand-code passages in the sample to see agreement.',
          });
        })
        .catch(err => {
          setSample(null);
          setError(err instanceof Error ? err.message : 'Could not draw a check sample');
        })
        .finally(() => setBusy(false));
    },
    [projectId]
  );

  useEffect(() => {
    if (open) load();
  }, [open, load]);

  const passages = sample?.passages || [];
  const current = passages[index] || null;
  const checked = useMemo(() => passages.filter(row => row.hand_codes != null).length, [passages]);

  useEffect(() => {
    if (!current) {
      setPicked([]);
      return;
    }
    setPicked(current.hand_codes != null ? [...current.hand_codes] : [...(current.ai_codes || [])]);
    setEditing(false);
  }, [current?.passage_key]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = useCallback(
    async (decision: 'agree' | 'change' | 'unsure') => {
      if (!sample?.sample_id || !current?.passage_key) return;
      setBusy(true);
      setError('');
      const codes =
        decision === 'agree' ? [...(current.ai_codes || [])] : decision === 'unsure' ? [] : picked;
      try {
        const result = await flowJson<AgreementPayload & { ok?: boolean }>(
          `/api/projects/${projectId}/interview-check-sample/hand-code`,
          {
            method: 'POST',
            body: JSON.stringify({
              sample_id: sample.sample_id,
              passage_key: current.passage_key,
              codes,
              decision,
            }),
          }
        );
        setAgreement(result);
        setSample(prev => {
          if (!prev) return prev;
          const next = (prev.passages || []).map(row =>
            row.passage_key === current.passage_key ? { ...row, hand_codes: codes, decision } : row
          );
          return { ...prev, passages: next };
        });
        setEditing(false);
        if (index < passages.length - 1) setIndex(index + 1);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not save hand codes');
      } finally {
        setBusy(false);
      }
    },
    [sample, current, picked, projectId, index, passages.length]
  );

  if (!open) return null;

  const progressPct = passages.length > 0 ? Math.round((100 * checked) / passages.length) : 0;
  const frameCodes = Array.from(
    new Set(passages.flatMap(row => row.ai_codes || []).concat(picked))
  );

  return (
    <div className="interview-check" data-testid="interview-check-sample">
      <div className="interview-check-layout">
        <div className="interview-check-main">
          <div className="interview-check-head">
            <div>
              <div className="interview-check-muted">
                {sample?.note || 'Random 10% of coded passages'}
              </div>
              <h2 className="interview-check-title">Check the coding</h2>
            </div>
            <div className="interview-check-muted" data-testid="interview-check-progress">
              {checked} of {passages.length || sample?.sample_size || 0} checked
            </div>
          </div>
          <div className="interview-check-bar" aria-hidden>
            <div style={{ width: `${progressPct}%` }} />
          </div>

          {error ? <p className="flow-error">{error}</p> : null}
          {busy && !current ? <p className="interview-check-muted">Drawing sample…</p> : null}

          {current ? (
            <div className="interview-check-card" data-testid="interview-check-card">
              <div className="interview-check-card-meta">
                <span>
                  {current.interview_label || current.source_id}
                  {current.start ? ` · ${current.start}` : ''}
                </span>
                <span>
                  Passage {index + 1} of {passages.length}
                </span>
              </div>
              <p className="interview-check-quote">“{current.text}”</p>
              <div className="interview-check-codes-label">
                Coded as{confidenceLabel(current.confidence)}
              </div>
              <div className="interview-check-chips">
                {(editing ? picked : current.ai_codes || []).map(label => (
                  <Button
                    key={label}
                    type="button"
                    className="interview-check-chip"
                    data-active={editing ? picked.includes(label) : true}
                    onClick={() => {
                      if (!editing) return;
                      setPicked(list =>
                        list.includes(label) ? list.filter(x => x !== label) : [...list, label]
                      );
                    }}
                  >
                    {label}
                    {!editing ? ' ✓' : picked.includes(label) ? ' ✓' : ''}
                  </Button>
                ))}
                {editing
                  ? frameCodes
                      .filter(
                        label =>
                          !(picked.includes(label) || (current.ai_codes || []).includes(label))
                      )
                      .map(label => (
                        <Button
                          key={`add-${label}`}
                          type="button"
                          className="interview-check-chip interview-check-chip-add"
                          onClick={() => setPicked(list => [...list, label])}
                        >
                          + {label}
                        </Button>
                      ))
                  : null}
              </div>
              <div className="interview-check-actions">
                {!editing ? (
                  <>
                    <Button
                      type="button"
                      className="flow-btn primary"
                      data-testid="interview-check-agree"
                      disabled={busy}
                      onClick={() => void submit('agree')}
                    >
                      Agree ⏎
                    </Button>
                    <Button
                      type="button"
                      className="flow-btn"
                      disabled={busy}
                      onClick={() => setEditing(true)}
                    >
                      Change codes E
                    </Button>
                    <Button
                      type="button"
                      className="flow-btn"
                      disabled={busy}
                      onClick={() => void submit('unsure')}
                    >
                      Not sure S
                    </Button>
                  </>
                ) : (
                  <Button
                    type="button"
                    className="flow-btn primary"
                    data-testid="interview-check-save-change"
                    disabled={busy || !picked.length}
                    onClick={() => void submit('change')}
                  >
                    Save changes
                  </Button>
                )}
                <span className="interview-check-spacer" />
                {current.source_id && current.passage_id && onOpenPassage ? (
                  <Button
                    type="button"
                    className="flow-btn"
                    onClick={() => onOpenPassage(current.source_id!, current.passage_id!)}
                  >
                    Open in transcript
                  </Button>
                ) : null}
              </div>
            </div>
          ) : null}

          <div className="interview-check-footer-actions">
            <Button
              type="button"
              className="flow-btn"
              disabled={busy}
              onClick={() => load(Date.now() % 10_000)}
            >
              Draw another 10%
            </Button>
            {onClose ? (
              <Button type="button" className="flow-btn" onClick={onClose}>
                Close
              </Button>
            ) : null}
          </div>
        </div>

        <aside className="interview-check-side" data-testid="interview-check-agreement">
          <div className="interview-check-side-block">
            <div className="interview-check-muted">
              Agreement so far · {agreement?.checked_count ?? 0} passages
            </div>
            <div className="interview-check-kappa-row">
              <strong data-testid="interview-check-kappa">
                {agreement?.kappa != null
                  ? `κ ${agreement.kappa.toFixed(2)}`
                  : agreement?.band && /not defined/i.test(agreement.band)
                    ? 'κ not defined'
                    : 'κ —'}
              </strong>
              <span className="interview-check-muted">
                {agreement?.exact_match_pct != null
                  ? `${agreement.exact_match_pct}% exact match`
                  : '—'}
              </span>
            </div>
            {agreement?.band ? (
              <div className="interview-check-band" data-testid="interview-check-band">
                {agreement.band}
              </div>
            ) : null}
          </div>
          <div className="interview-check-side-block">
            <div className="interview-check-muted">By code</div>
            <ul className="interview-check-by-code">
              {(agreement?.by_code || []).map(row => (
                <li key={row.label} data-warn={row.note === 'check more' || undefined}>
                  <span>{row.label}</span>
                  <span>
                    {row.kappa != null
                      ? `κ ${row.kappa.toFixed(2)}${row.note ? ` · ${row.note}` : ''}`
                      : row.note || '—'}
                  </span>
                </li>
              ))}
              {!agreement?.by_code?.length ? (
                <li className="interview-check-muted">Check passages to see per-code κ.</li>
              ) : null}
            </ul>
          </div>
          <p className="interview-check-side-note">
            Low-confidence passages are always in the sample. The rest is random.
          </p>
          <p className="interview-check-side-foot">
            Agreement and your edits go in the audit log and the methods note of the report.
          </p>
        </aside>
      </div>
    </div>
  );
}
