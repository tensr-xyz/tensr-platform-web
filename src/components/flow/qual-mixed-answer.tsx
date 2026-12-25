'use client';

import Link from 'next/link';
import { CheckedQuotes } from '@/components/flow/checked-quotes';
import {
  ChatEvidenceQuality,
  type ChatEvidenceQualityPayload,
} from '@/components/flow/chat-evidence-quality';
import type { ProvenanceQuote } from '@/lib/quote-provenance';
import './qual-mixed-answer.css';

export type QualMixedTheme = {
  label: string;
  interviews?: string;
  interview_person_count?: number;
  interview_count?: number;
  survey_percent?: number | null;
  survey_n?: number | null;
  segment_percent?: number | null;
  sig_letter?: string | null;
  based_on?: string[];
};

export type QualMixedAnswerPayload = {
  ok?: boolean;
  tag?: string;
  lead?: string;
  themes?: QualMixedTheme[];
  quotes?: ProvenanceQuote[];
  interview_count?: number;
  evidence_quality?: ChatEvidenceQualityPayload | null;
  segment_scope?: string[];
  section_scope?: string[];
  concept_scope?: string[];
};

type QualMixedAnswerProps = {
  payload: QualMixedAnswerPayload;
  projectId?: string;
};

/** TEN-305 C17 / Paper Q4: interviews + survey thematic answer. */
export function QualMixedAnswer({ payload, projectId }: QualMixedAnswerProps) {
  const themes = payload.themes || [];
  const quotes = payload.quotes || [];
  return (
    <section className="qual-mixed-answer" data-testid="qual-mixed-answer">
      <div className="qual-mixed-answer-tag" data-testid="qual-mixed-tag">
        {payload.tag || 'Interviews + survey'}
      </div>
      {payload.lead ? (
        <p className="qual-mixed-answer-lead" data-testid="qual-mixed-lead">
          {payload.lead}
        </p>
      ) : null}
      {themes.some(theme => (theme.based_on || []).length) ? (
        <div className="qual-mixed-based" data-testid="qual-mixed-based">
          {(themes[0]?.based_on || []).map(question => (
            <Link
              key={question}
              className="qual-mixed-based-chip"
              href={
                projectId
                  ? `/flow/p/${projectId}/interviews?view=grids&question=${encodeURIComponent(question)}`
                  : '#'
              }
            >
              Based on {question}
            </Link>
          ))}
        </div>
      ) : null}
      {themes.length ? (
        <table className="qual-mixed-answer-table" data-testid="qual-mixed-themes">
          <thead>
            <tr>
              <th>Theme</th>
              <th>Interviews</th>
              <th>Survey · all</th>
              <th>Segment</th>
            </tr>
          </thead>
          <tbody>
            {themes.map(theme => (
              <tr key={theme.label}>
                <td>{theme.label}</td>
                <td>{theme.interviews || '—'}</td>
                <td>
                  {theme.survey_percent != null ? `${theme.survey_percent}%` : '—'}
                  {theme.sig_letter ? ` ${theme.sig_letter}` : ''}
                </td>
                <td>{theme.segment_percent != null ? `${theme.segment_percent}%` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      {quotes.length ? (
        <div className="qual-mixed-answer-quotes">
          <div className="qual-mixed-answer-quotes-label">Checked quotes</div>
          <CheckedQuotes projectId={projectId} quotes={quotes} testId="qual-mixed-quotes" />
        </div>
      ) : null}
      {payload.evidence_quality ? (
        <ChatEvidenceQuality
          projectId={projectId}
          quality={payload.evidence_quality}
          scope={{
            segments: [...(payload.segment_scope || []), ...(payload.section_scope || [])],
            concepts: payload.concept_scope || [],
          }}
          quoteIds={quotes
            .map((q, i) => String(q.passage_id || q.interview_id || `q${i}`))
            .filter(Boolean)}
          transcriptId={quotes[0]?.interview_id || undefined}
        />
      ) : null}
    </section>
  );
}

export function isQualMixedPayload(value: unknown): value is QualMixedAnswerPayload {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return (
    row.kind === 'qual_mixed' ||
    Boolean((row.resultView as { qualMixed?: boolean } | undefined)?.qualMixed)
  );
}
