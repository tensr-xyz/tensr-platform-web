'use client';

import { CheckedQuotes } from '@/components/flow/checked-quotes';
import {
  ChatEvidenceQuality,
  type ChatEvidenceQualityPayload,
} from '@/components/flow/chat-evidence-quality';
import type { ProvenanceQuote } from '@/lib/quote-provenance';
import './qual-group-comparison.css';

export type QualGroupRow = {
  type?: string;
  finding?: string;
  theme?: string;
  left_group?: string;
  right_group?: string;
  left_count?: number;
  right_count?: number;
  left_of?: string;
  right_of?: string;
  strength?: string;
  strength_score?: number;
  evidence?: string;
};

export type QualGroupCharts = {
  pie?: Array<{ label: string; value: number; share?: number }>;
  bar?: Array<{
    label: string;
    left: number;
    right: number;
    left_group?: string;
    right_group?: string;
  }>;
};

export type QualGroupComparisonPayload = {
  ok?: boolean;
  tag?: string;
  lead?: string;
  used?: string[];
  left_group?: string;
  right_group?: string;
  rows?: QualGroupRow[];
  themes?: Array<Record<string, unknown>>;
  charts?: QualGroupCharts;
  quotes?: ProvenanceQuote[];
  evidence_quality?: ChatEvidenceQualityPayload | null;
  segment_scope?: string[];
  section_scope?: string[];
  concept_scope?: string[];
};

type Props = {
  payload: QualGroupComparisonPayload;
  projectId?: string;
};

/** TEN-305 C46: similarities / differences with strength, charts, checked quotes. */
export function QualGroupComparison({ payload, projectId }: Props) {
  const rows = payload.rows || [];
  const charts = payload.charts || {};
  const pie = charts.pie || [];
  const bars = charts.bar || [];
  const maxBar = Math.max(1, ...bars.flatMap(b => [b.left || 0, b.right || 0]));
  const pieTotal = pie.reduce((sum, slice) => sum + (slice.value || 0), 0) || 1;

  return (
    <section className="qual-group-comparison" data-testid="qual-group-comparison">
      <div className="qual-group-comparison-tag" data-testid="qual-group-tag">
        {payload.tag || 'Group comparison'}
      </div>
      {payload.used?.length ? (
        <p className="qual-group-comparison-used" data-testid="qual-group-used">
          Used: {payload.used.join(', ')}
        </p>
      ) : null}
      {payload.lead ? (
        <p className="qual-group-comparison-lead" data-testid="qual-group-lead">
          {payload.lead}
        </p>
      ) : null}

      {rows.length ? (
        <table className="qual-group-comparison-table" data-testid="qual-group-rows">
          <thead>
            <tr>
              <th>Type</th>
              <th>Finding</th>
              <th>Strength</th>
              <th>Evidence</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <tr key={`${row.theme}-${row.finding}`}>
                <td>{row.type || row.finding || '—'}</td>
                <td>
                  {row.theme}
                  {row.left_of || row.right_of
                    ? ` (${row.left_of || '—'} vs ${row.right_of || '—'})`
                    : ''}
                </td>
                <td>{row.strength || '—'}</td>
                <td>{row.evidence || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}

      {(pie.length > 0 || bars.length > 0) && (
        <div className="qual-group-comparison-charts" data-testid="qual-group-charts">
          {pie.length ? (
            <div className="qual-group-pie" data-testid="qual-group-pie">
              <div className="qual-group-chart-label">
                {payload.left_group || 'Left'} theme share
              </div>
              <div
                className="qual-group-pie-disc"
                style={{
                  background: conicGradient(pie, pieTotal),
                }}
                aria-hidden
              />
              <ul className="qual-group-pie-legend">
                {pie.map(slice => (
                  <li key={slice.label}>
                    {slice.label}: {slice.value}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {bars.length ? (
            <div className="qual-group-bars" data-testid="qual-group-bars">
              <div className="qual-group-chart-label">
                {payload.left_group || 'Left'} vs {payload.right_group || 'Right'}
              </div>
              {bars.map(bar => (
                <div key={bar.label} className="qual-group-bar-row">
                  <div className="qual-group-bar-label">{bar.label}</div>
                  <div className="qual-group-bar-tracks">
                    <div
                      className="qual-group-bar left"
                      style={{ width: `${((bar.left || 0) / maxBar) * 100}%` }}
                      title={`${payload.left_group}: ${bar.left}`}
                    />
                    <div
                      className="qual-group-bar right"
                      style={{ width: `${((bar.right || 0) / maxBar) * 100}%` }}
                      title={`${payload.right_group}: ${bar.right}`}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      )}

      {payload.quotes?.length ? (
        <div className="qual-group-comparison-quotes">
          <div className="qual-group-comparison-quotes-label">Checked quotes</div>
          <CheckedQuotes projectId={projectId} quotes={payload.quotes} testId="qual-group-quotes" />
        </div>
      ) : null}
      {payload.evidence_quality ? (
        <ChatEvidenceQuality
          projectId={projectId}
          quality={payload.evidence_quality}
          scope={{
            segments: [
              ...(payload.segment_scope || []),
              ...(payload.section_scope || []),
              ...(payload.left_group ? [payload.left_group] : []),
              ...(payload.right_group ? [payload.right_group] : []),
            ],
            concepts: payload.concept_scope || [],
          }}
          quoteIds={(payload.quotes || [])
            .map((q, i) => String(q.passage_id || q.interview_id || `q${i}`))
            .filter(Boolean)}
          transcriptId={payload.quotes?.[0]?.interview_id || undefined}
        />
      ) : null}
    </section>
  );
}

const PIE_COLORS = ['#1f6b45', '#3d8b6e', '#7bb89a', '#c5e3d4', '#94a3b8', '#64748b'];

function conicGradient(pie: Array<{ label: string; value: number }>, total: number): string {
  let cursor = 0;
  const parts: string[] = [];
  pie.forEach((slice, index) => {
    const start = (cursor / total) * 360;
    cursor += slice.value || 0;
    const end = (cursor / total) * 360;
    parts.push(`${PIE_COLORS[index % PIE_COLORS.length]} ${start}deg ${end}deg`);
  });
  return `conic-gradient(${parts.join(', ')})`;
}

export function isQualGroupComparisonPayload(value: unknown): value is QualGroupComparisonPayload {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return (
    row.kind === 'qual_group_comparison' ||
    Boolean((row.resultView as { qualGroupComparison?: boolean } | undefined)?.qualGroupComparison)
  );
}
