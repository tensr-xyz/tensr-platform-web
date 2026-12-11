'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { flowJson } from '@/lib/flow-api';
import './concept-scorecard-screen.css';

export type ScorecardCode = {
  label?: string;
  display?: string;
  interview_people?: number;
  survey_percent?: number | null;
};

export type ScorecardRow = {
  id: string;
  letter?: string;
  label: string;
  short_label?: string;
  description?: string;
  liking_top2_percent?: number | null;
  preference_percent?: number | null;
  preferred_letters?: string;
  preference_display?: string | null;
  interview_prefer_count?: number;
  interview_prefer_label?: string;
  liked_for?: ScorecardCode[];
  put_off_by?: ScorecardCode[];
  winner?: boolean;
};

export type ScorecardView = {
  badge?: string;
  meta?: string;
  lead?: string;
  footnote?: string;
  rows?: ScorecardRow[];
  reached_count?: number;
  interview_total?: number;
  segment_filter?: string | null;
  segment_options?: string[];
};

export type ConceptScorecardConcept = {
  id: string;
  label: string;
  description?: string;
  letter?: string;
};

export type ConceptScorecardInterview = {
  id: string;
  label?: string;
  preferred_concept_id?: string | null;
  reached_concept_section?: boolean;
  segments?: Record<string, string>;
  liked_for?: Record<string, { code?: string; label?: string }[]>;
  put_off_by?: Record<string, { code?: string; label?: string }[]>;
};

/** Format a liking / preference cell the way Q5 shows it. */
export function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  return `${Math.round(Number(value))}%`;
}

export function preferenceCell(row: ScorecardRow): { text: string; letters: string; sig: boolean } {
  const letters = String(row.preferred_letters || '').trim();
  if (row.preference_display) {
    const cleaned = row.preference_display.replace(/\s+/g, ' ').trim();
    const match = cleaned.match(/^(\d+%)\s*(.*)$/);
    if (match) {
      return { text: match[1]!, letters: match[2] || letters, sig: Boolean(match[2] || letters) };
    }
  }
  return {
    text: formatPercent(row.preference_percent),
    letters,
    sig: Boolean(letters),
  };
}

export function codeLines(codes: ScorecardCode[] | undefined): string[] {
  return (codes || []).map(row => String(row.display || row.label || '').trim()).filter(Boolean);
}

/** Build the POST body for /concept-scorecard from panel inputs. */
export function scorecardRequestBody(input: {
  concepts: ConceptScorecardConcept[];
  interviews: ConceptScorecardInterview[];
  segmentFilter?: string | null;
  surveyRows?: Record<string, unknown>[];
  likingColumns?: Record<string, string>;
  preferenceColumn?: string | null;
  weightColumn?: string | null;
  valueLabels?: Record<string, Record<string, string>>;
  conceptSectionLabel?: string;
  addSlide?: boolean;
}): Record<string, unknown> {
  return {
    concepts: input.concepts,
    interviews: input.interviews,
    survey_rows: input.surveyRows || [],
    liking_columns: input.likingColumns || {},
    preference_column: input.preferenceColumn || null,
    weight_column: input.weightColumn || null,
    value_labels: input.valueLabels || {},
    segment_filter: input.segmentFilter || null,
    interview_segment_key: 'Age',
    concept_section_label: input.conceptSectionLabel || 'the concept section',
    add_slide: Boolean(input.addSlide),
  };
}

export function ConceptScorecardScreen({
  projectId,
  concepts,
  interviews,
  surveyRows = [],
  likingColumns = {},
  preferenceColumn = null,
  weightColumn = null,
  valueLabels = {},
  conceptSectionLabel = 'section 3',
  onSlideAdded,
}: {
  projectId: string;
  concepts: ConceptScorecardConcept[];
  interviews: ConceptScorecardInterview[];
  surveyRows?: Record<string, unknown>[];
  likingColumns?: Record<string, string>;
  preferenceColumn?: string | null;
  weightColumn?: string | null;
  valueLabels?: Record<string, Record<string, string>>;
  conceptSectionLabel?: string;
  onSlideAdded?: (slide: Record<string, unknown>) => void;
}) {
  const [segment, setSegment] = useState<string>('');
  const [card, setCard] = useState<ScorecardView | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [slideNote, setSlideNote] = useState('');

  const load = useCallback(
    async (opts?: { segmentFilter?: string; addSlide?: boolean }) => {
      if (!projectId || !concepts.length) {
        setCard(null);
        return;
      }
      setBusy(true);
      setError('');
      try {
        const body = scorecardRequestBody({
          concepts,
          interviews,
          segmentFilter: opts?.segmentFilter ?? (segment || null),
          surveyRows,
          likingColumns,
          preferenceColumn,
          weightColumn,
          valueLabels,
          conceptSectionLabel,
          addSlide: opts?.addSlide,
        });
        const data = await flowJson<{
          scorecard?: ScorecardView;
          slide?: Record<string, unknown>;
        }>(`/api/projects/${projectId}/concept-scorecard`, {
          method: 'POST',
          body: JSON.stringify(body),
        });
        setCard(data.scorecard || null);
        if (opts?.addSlide && data.slide) {
          onSlideAdded?.(data.slide);
          setSlideNote('Scorecard slide ready to add to the deck.');
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not build the scorecard');
        setCard(null);
      } finally {
        setBusy(false);
      }
    },
    [
      projectId,
      concepts,
      interviews,
      segment,
      surveyRows,
      likingColumns,
      preferenceColumn,
      weightColumn,
      valueLabels,
      conceptSectionLabel,
      onSlideAdded,
    ]
  );

  useEffect(() => {
    void load({ segmentFilter: segment || undefined });
  }, [load, segment]);

  const segments = useMemo(() => card?.segment_options || [], [card?.segment_options]);
  const winner = card?.rows?.find(row => row.winner);

  if (!concepts.length) {
    return (
      <div className="concept-scorecard-empty" data-testid="concept-scorecard-empty">
        Add concepts on Details before opening the scorecard.
      </div>
    );
  }

  if (error) {
    return (
      <div className="concept-scorecard-error" data-testid="concept-scorecard-error">
        {error}
      </div>
    );
  }

  if (!card) {
    return (
      <div className="concept-scorecard-empty" data-testid="concept-scorecard-loading">
        {busy ? 'Building scorecard…' : 'No scorecard yet.'}
      </div>
    );
  }

  return (
    <section className="concept-scorecard" data-testid="concept-scorecard">
      <header className="concept-scorecard-head">
        <div className="concept-scorecard-meta-row">
          <span className="concept-scorecard-badge">{card.badge || 'Concept test'}</span>
          <span className="concept-scorecard-meta">{card.meta}</span>
        </div>
        <h1 className="concept-scorecard-lead">{card.lead}</h1>
      </header>

      <div className="concept-scorecard-table" role="table" aria-label="Concept scorecard">
        <div className="concept-scorecard-cols" role="row">
          <span style={{ width: 170, paddingLeft: 10 }}>Concept</span>
          <span style={{ width: 100, textAlign: 'right' }}>Liking top 2</span>
          <span style={{ width: 110, textAlign: 'right' }}>Preferred</span>
          <span style={{ width: 140, textAlign: 'right', paddingRight: 24 }}>Interviews</span>
          <span style={{ flex: 1 }}>Liked for</span>
          <span style={{ flex: 1 }}>Put off by</span>
        </div>
        {(card.rows || []).map(row => {
          const pref = preferenceCell(row);
          const liked = codeLines(row.liked_for);
          const putOff = codeLines(row.put_off_by);
          return (
            <div
              key={row.id}
              className="concept-scorecard-row"
              role="row"
              data-winner={row.winner ? 'true' : 'false'}
              data-testid={`concept-scorecard-row-${row.id}`}
            >
              <div className="concept-scorecard-concept">
                <strong>{row.label}</strong>
                {row.description ? <span>{row.description}</span> : null}
              </div>
              <div className="concept-scorecard-num">{formatPercent(row.liking_top2_percent)}</div>
              <div className="concept-scorecard-pref" data-sig={pref.sig ? 'true' : 'false'}>
                {pref.text}
                {pref.letters ? <small>{pref.letters}</small> : null}
              </div>
              <div className="concept-scorecard-iv">{row.interview_prefer_label}</div>
              <div className="concept-scorecard-codes">
                {liked.length
                  ? liked.map(line => {
                      const [label, rest] = splitCodeLine(line);
                      return (
                        <div key={line}>
                          {label}
                          {rest ? <span> · {rest}</span> : null}
                        </div>
                      );
                    })
                  : null}
              </div>
              <div className="concept-scorecard-codes">
                {putOff.length
                  ? putOff.map(line => {
                      const [label, rest] = splitCodeLine(line);
                      return (
                        <div key={line}>
                          {label}
                          {rest ? <span> · {rest}</span> : null}
                        </div>
                      );
                    })
                  : null}
              </div>
            </div>
          );
        })}
      </div>

      <footer className="concept-scorecard-foot">
        <p className="concept-scorecard-note">{card.footnote}</p>
        <div className="concept-scorecard-actions">
          {segments.map(option => (
            <Button
              key={option}
              type="button"
              data-active={segment === option ? 'true' : 'false'}
              data-testid={`concept-scorecard-split-${option}`}
              onClick={() => setSegment(current => (current === option ? '' : option))}
            >
              {segment === option
                ? `All ages`
                : `Split by ${option.includes('age') || /-|–|\+|\d/.test(option) ? 'age band' : option}`}
            </Button>
          ))}
          {!segments.length ? (
            <Button type="button" disabled>
              Split by age band
            </Button>
          ) : null}
          <Button
            type="button"
            data-testid="concept-scorecard-add-slide"
            onClick={() => void load({ addSlide: true, segmentFilter: segment || undefined })}
          >
            Add scorecard slide to deck
          </Button>
          {winner ? (
            <Button
              type="button"
              data-testid="concept-scorecard-quotes"
              disabled
              title="Quote drill-down uses the checked quote finder"
            >
              Show quotes for {winner.short_label || winner.label}
            </Button>
          ) : null}
        </div>
        {slideNote ? <p className="concept-scorecard-note">{slideNote}</p> : null}
      </footer>
    </section>
  );
}

function splitCodeLine(line: string): [string, string] {
  const idx = line.indexOf(' · ');
  if (idx < 0) return [line, ''];
  return [line.slice(0, idx), line.slice(idx + 3)];
}
