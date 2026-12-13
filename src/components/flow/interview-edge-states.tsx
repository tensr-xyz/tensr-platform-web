'use client';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/rest';
import './interview-edge-states.css';
import { Loader } from '@/components/molecules/loading';

export type InterviewEdgeAction = {
  id: string;
  label: string;
};

export type InterviewEdgeFailure = {
  kind: string;
  tone?: 'error' | 'warn' | string;
  title: string;
  body: string;
  filename?: string;
  unmatched_count?: number;
  actions?: InterviewEdgeAction[];
};

export type EmptyInterviewsEdge = {
  kind?: string;
  eyebrow?: string;
  title?: string;
  body?: string;
  cards?: Array<{ id: string; title: string; body: string; enabled?: boolean }>;
  hint?: string;
};

export const DEFAULT_EMPTY_INTERVIEWS_EDGE: EmptyInterviewsEdge = {
  kind: 'empty_interviews',
  eyebrow: 'Interviews tab · no interviews yet',
  title: 'Add interviews to sit next to your survey',
  body: 'Upload transcripts or recordings, or import from a research platform. People you interview can be linked to their survey answers.',
  cards: [
    { id: 'upload', title: 'Upload', body: '.docx .txt .vtt .srt, audio, video', enabled: true },
    { id: 'import', title: 'Import', body: 'Recollective, Dscout and 12 more', enabled: false },
  ],
  hint: 'No guide yet? Add one in Details so answers follow your questions',
};

/** K1 bad-file card — same wording as the API unsupported_file_edge helper. */
export function unsupportedFileEdge(filename: string): InterviewEdgeFailure {
  const name = (filename || 'This file').split(/[/\\]/).pop() || 'This file';
  return {
    kind: 'unsupported_file',
    tone: 'error',
    title: `${name} isn't a supported file`,
    body: 'Export it as .docx or .txt and add it again.',
    filename: name,
    actions: [],
  };
}

/** K1 bad-file card — same wording as the API unreadable_file_edge helper. */
export function unreadableFileEdge(filename: string): InterviewEdgeFailure {
  const name = (filename || 'This file').split(/[/\\]/).pop() || 'This file';
  return {
    kind: 'unreadable_file',
    tone: 'error',
    title: `${name} couldn't be read`,
    body: 'Export it as .docx or .txt and add it again.',
    filename: name,
    actions: [],
  };
}

/** K1 no-survey-match card — same wording as the API no_survey_match_edge helper. */
export function noSurveyMatchEdge(unmatchedCount: number): InterviewEdgeFailure | null {
  const count = Math.max(0, Math.floor(unmatchedCount || 0));
  if (count <= 0) return null;
  const noun = count === 1 ? 'person' : 'people';
  return {
    kind: 'no_survey_match',
    tone: 'warn',
    title: `No survey respondents matched these ${count} ${noun}`,
    body: 'No IDs or emails in the files. Link them by hand, or upload a sheet of name → respondent ID.',
    unmatched_count: count,
    actions: [
      { id: 'link_by_hand', label: 'Link by hand' },
      { id: 'upload_sheet', label: 'Upload sheet' },
      { id: 'leave_unlinked', label: 'Leave unlinked' },
    ],
  };
}

export function unmatchedParticipantCount(
  speakers: Array<{
    role?: string;
    match_method?: string;
    respondent_id?: string | number;
  }> = []
): number {
  return speakers.filter(speaker => {
    if (String(speaker.role || '') !== 'participant') return false;
    const respondent = String(speaker.respondent_id ?? '').trim();
    return !respondent || respondent.toLowerCase() === 'nan';
  }).length;
}

export function parseInterviewUploadError(
  status: number,
  text: string,
  filename: string
): InterviewEdgeFailure | null {
  if (status !== 400) return null;
  try {
    const payload = JSON.parse(text) as { detail?: { edge?: InterviewEdgeFailure } | string };
    const detail = payload.detail;
    if (detail && typeof detail === 'object' && detail.edge?.kind) {
      return detail.edge;
    }
  } catch {
    /* plain text body */
  }
  if (
    /supported file|isn't a supported|\.pages|\.pdf|\.rtf/i.test(text) ||
    text.includes(filename)
  ) {
    return unsupportedFileEdge(filename);
  }
  return null;
}

/** Visible placeholder while GET /interviews is in flight (QA: no blank tab). */
export function InterviewsLoadingState() {
  return (
    <div
      className="interview-edge-loading"
      data-testid="interview-edge-loading"
      aria-busy="true"
      aria-live="polite"
    >
      <Loader size="sm" centered message="Loading interviews" />
      <div className="interview-edge-loading-stack" aria-hidden>
        <Skeleton className="interview-edge-loading-line short" />
        <Skeleton className="interview-edge-loading-line" />
        <Skeleton className="interview-edge-loading-line" />
        <div className="interview-edge-loading-cards">
          <Skeleton className="interview-edge-loading-card" />
          <Skeleton className="interview-edge-loading-card" />
        </div>
      </div>
    </div>
  );
}

/** Paper K1 · empty Interviews tab. */
export function EmptyInterviewsState({
  edge,
  onUpload,
}: {
  edge?: EmptyInterviewsEdge | null;
  onUpload: () => void;
}) {
  const copy = edge?.kind === 'empty_interviews' ? edge : DEFAULT_EMPTY_INTERVIEWS_EDGE;
  // Fieldwork record/Zoom cards are out of TEN-298 scope even if an older API sends them.
  const rawCards = copy.cards?.length ? copy.cards : DEFAULT_EMPTY_INTERVIEWS_EDGE.cards;
  const cards = (rawCards || []).filter(card => card.id !== 'record');

  return (
    <div className="interview-edge-empty" data-testid="interview-edge-empty">
      <p className="interview-edge-empty-eyebrow">{copy.eyebrow}</p>
      <h1 className="interview-edge-empty-title">{copy.title}</h1>
      <p className="interview-edge-empty-body">{copy.body}</p>
      <div className="interview-edge-empty-cards">
        {(cards || []).map(card => {
          const enabled = card.enabled !== false;
          return (
            <Button
              key={card.id}
              type="button"
              variant="unstyled"
              size="compact"
              className="interview-edge-empty-card !whitespace-normal"
              disabled={!enabled}
              data-enabled={enabled || undefined}
              onClick={() => {
                if (enabled && card.id === 'upload') onUpload();
              }}
            >
              <strong>{card.title}</strong>
              <span>{card.body}</span>
            </Button>
          );
        })}
      </div>
      {copy.hint ? (
        <p className="interview-edge-empty-hint" data-testid="interview-edge-empty-hint">
          {copy.hint}
        </p>
      ) : null}
    </div>
  );
}

/** Paper K1 · When things go wrong failure cards. */
export function InterviewEdgeFailures({
  failures,
  onAction,
  title = 'When things go wrong',
}: {
  failures: InterviewEdgeFailure[];
  onAction?: (failure: InterviewEdgeFailure, actionId: string) => void;
  title?: string;
}) {
  const shown = failures.filter(row => row?.title);
  if (!shown.length) return null;

  return (
    <section
      className="interview-edge-failures"
      aria-label={title}
      data-testid="interview-edge-failures"
    >
      <h2 className="interview-edge-failures-title">{title}</h2>
      {shown.map(failure => {
        const tone = failure.tone === 'warn' ? 'warn' : 'error';
        return (
          <div
            key={`${failure.kind}-${failure.title}`}
            className="interview-edge-failure"
            data-tone={tone}
            data-kind={failure.kind}
          >
            <span className="interview-edge-failure-mark" aria-hidden>
              {tone === 'warn' ? '!' : '✕'}
            </span>
            <div className="interview-edge-failure-body">
              <p className="interview-edge-failure-title">{failure.title}</p>
              <p className="interview-edge-failure-copy">{failure.body}</p>
              {(failure.actions || []).length ? (
                <div className="interview-edge-failure-actions">
                  {(failure.actions || []).map(action => (
                    <Button
                      key={action.id}
                      type="button"
                      className={
                        action.id === 'leave_unlinked'
                          ? 'interview-edge-failure-link muted'
                          : 'interview-edge-failure-link'
                      }
                      onClick={() => onAction?.(failure, action.id)}
                    >
                      {action.label}
                    </Button>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        );
      })}
    </section>
  );
}
