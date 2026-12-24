'use client';

import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ChoiceSelect } from '@/components/ui/select';
import { flowFetch } from '@/lib/flow-api';
import './speaker-check-dialog.css';

export type SpeakerCheckVoice = {
  id?: string;
  name?: string;
  role?: string;
  flag?: string;
  sample_line?: string;
  talk_share?: number;
  turns?: number;
  email?: string;
  respondent_id?: string | number;
  match_method?: string;
  survey_label?: string;
  segments?: Record<string, string>;
};

export type SpeakerCheckInterview = {
  id: string;
  filename?: string;
  display_label?: string;
  pseudonym?: string;
  speakers?: SpeakerCheckVoice[];
  speakers_found?: string;
  status?: string;
  status_label?: string;
  language?: string;
  passage_count?: number;
  survey_summary?: string;
  segments_summary?: string;
};

const ROLE_OPTIONS = [
  { value: 'interviewer', label: 'Interviewer' },
  { value: 'participant', label: 'Participant' },
  { value: 'translator', label: 'Translator' },
  { value: 'unknown', label: 'Unknown' },
];

const AGE_OPTIONS = [
  { value: '', label: 'Age band…' },
  { value: '18-34', label: '18-34' },
  { value: '35-54', label: '35-54' },
  { value: '55+', label: '55+' },
];

export function speakerFlagLabel(speaker: SpeakerCheckVoice): string | null {
  const name = String(speaker.name || '').trim() || 'Speaker';
  if (speaker.flag === 'unnamed' || speaker.flag === 'ambiguous') {
    return `${name} unnamed`;
  }
  return null;
}

export function talkShareLabel(share: number | undefined): string {
  if (share == null || Number.isNaN(share)) return '—';
  const pct = Math.round(share * 100);
  return `${pct}%`;
}

export function unnamedVoiceCount(speakers: SpeakerCheckVoice[]): number {
  return speakers.filter(s => s.flag === 'unnamed' || s.flag === 'ambiguous').length;
}

export function speakerCheckFooter(speakers: SpeakerCheckVoice[]): string {
  const n = unnamedVoiceCount(speakers);
  if (!n) return `${speakers.length} voice${speakers.length === 1 ? '' : 's'} ready`;
  return `${n} voice${n === 1 ? '' : 's'} unnamed`;
}

export function surveyCellLabel(speaker: {
  role?: string;
  survey_label?: string;
  match_method?: string;
  respondent_id?: string | number;
  segments?: Record<string, string>;
}): string {
  if (speaker.role === 'interviewer' || speaker.role === 'translator') {
    return 'Not counted';
  }
  if (speaker.survey_label) return speaker.survey_label;
  const rid = String(speaker.respondent_id || '').trim();
  if (rid && speaker.match_method) {
    const words =
      speaker.match_method === 'email'
        ? 'matched on email'
        : speaker.match_method === 'hand'
          ? 'linked by hand'
          : 'matched on ID';
    return `R${rid} — ${words}`;
  }
  if (speaker.segments && Object.keys(speaker.segments).length) {
    return 'Segments set by hand';
  }
  return 'Pick a respondent →';
}

type DraftVoice = {
  id: string;
  voiceLabel: string;
  name: string;
  role: string;
  flag?: string;
  sample_line: string;
  talk_share?: number;
  email: string;
  linkRespondentId: string;
  ageBand: string;
  surveyLabel: string;
  editingSurvey: boolean;
};

/** Paper I4 · Interviews · Speaker check — rename, roles, and survey link. */
export function SpeakerCheckDialog({
  projectId,
  interview,
  open,
  onOpenChange,
  onSaved,
  preRedactionEmails,
}: {
  projectId: string;
  interview: SpeakerCheckInterview | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved?: (interview: SpeakerCheckInterview) => void;
  preRedactionEmails?: Record<string, string>;
}) {
  const [drafts, setDrafts] = useState<DraftVoice[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !interview) return;
    const rows = (interview.speakers || []).map((speaker, index) => {
      const id = String(speaker.id || `v${index + 1}`);
      const name = String(speaker.name || `Speaker ${index + 1}`);
      const segments = speaker.segments || {};
      return {
        id,
        voiceLabel: name,
        name,
        role:
          speaker.role === 'interviewer' ||
          speaker.role === 'participant' ||
          speaker.role === 'translator'
            ? speaker.role
            : 'participant',
        flag: speaker.flag,
        sample_line: String(speaker.sample_line || ''),
        talk_share: speaker.talk_share,
        email: String(speaker.email || ''),
        linkRespondentId: String(speaker.respondent_id || ''),
        ageBand: String(segments['Age band'] || ''),
        surveyLabel: surveyCellLabel(speaker),
        editingSurvey: false,
      };
    });
    setDrafts(rows);
    setError(null);
    setBusy(false);
  }, [open, interview]);

  const voiceCount = drafts.length;
  const footer = useMemo(() => speakerCheckFooter(drafts), [drafts]);

  const save = async () => {
    if (!interview?.id) return;
    setBusy(true);
    setError(null);
    try {
      const speakersResponse = await flowFetch(
        `/api/projects/${projectId}/interviews/${interview.id}/speakers`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            speakers: drafts.map(row => ({
              id: row.id,
              name: row.name.trim() || row.voiceLabel,
              role: row.role,
            })),
          }),
        }
      );
      if (!speakersResponse.ok) {
        throw new Error((await speakersResponse.text()) || 'Could not save speakers');
      }

      const surveySpeakers = drafts
        .filter(row => row.role === 'participant')
        .map(row => {
          const payload: Record<string, unknown> = { id: row.id };
          if (row.email.trim()) payload.email = row.email.trim();
          if (row.linkRespondentId.trim()) {
            payload.link_respondent_id = row.linkRespondentId.trim();
          }
          if (row.ageBand.trim() && !row.linkRespondentId.trim() && !row.email.trim()) {
            payload.segments = { 'Age band': row.ageBand.trim() };
          }
          return payload;
        })
        .filter(
          row =>
            row.email ||
            row.link_respondent_id ||
            (row.segments && Object.keys(row.segments as object).length)
        );

      let interviewOut: SpeakerCheckInterview | undefined;
      const speakersPayload = (await speakersResponse.json()) as {
        interview?: SpeakerCheckInterview;
      };
      interviewOut = speakersPayload.interview;

      if (surveySpeakers.length) {
        const linkResponse = await flowFetch(
          `/api/projects/${projectId}/interviews/${interview.id}/survey-link`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              speakers: surveySpeakers,
              pre_redaction_emails: preRedactionEmails || {},
            }),
          }
        );
        if (!linkResponse.ok) {
          const text = await linkResponse.text();
          let message = text || 'Could not link survey respondents';
          try {
            const parsed = JSON.parse(text) as { detail?: string | { message?: string } };
            if (typeof parsed.detail === 'string' && parsed.detail.trim()) {
              message = parsed.detail;
            } else if (
              parsed.detail &&
              typeof parsed.detail === 'object' &&
              typeof parsed.detail.message === 'string'
            ) {
              message = parsed.detail.message;
            }
          } catch {
            /* plain text body */
          }
          throw new Error(message);
        }
        const linkPayload = (await linkResponse.json()) as { interview?: SpeakerCheckInterview };
        interviewOut = linkPayload.interview || interviewOut;
      }

      if (!interviewOut) throw new Error('No interview returned');
      onSaved?.(interviewOut);
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save speakers');
    } finally {
      setBusy(false);
    }
  };

  const fileLabel = interview?.display_label || interview?.pseudonym || interview?.filename || '';
  const meta = [fileLabel, interview?.speakers_found].filter(Boolean).join(' · ');

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="speaker-check-dialog z-[200]"
        overlayClassName="z-[200]"
        aria-describedby="speaker-check-copy"
      >
        <div className="speaker-check-head">
          {meta ? <p className="speaker-check-meta">{meta}</p> : null}
          <DialogTitle className="speaker-check-title">Check who&apos;s speaking</DialogTitle>
          <DialogDescription id="speaker-check-copy" className="speaker-check-lede">
            We found {voiceCount} voice{voiceCount === 1 ? '' : 's'}. Name each person and link each
            participant to their survey row so their codes count against the right segment.
          </DialogDescription>
        </div>

        <div className="speaker-check-table" role="table" aria-label="Speaker check">
          <div className="speaker-check-table-head" role="row">
            <span role="columnheader">Voice</span>
            <span role="columnheader">Sample line</span>
            <span role="columnheader">Name</span>
            <span role="columnheader">Role</span>
            <span role="columnheader">Survey respondent</span>
            <span role="columnheader">Talk</span>
          </div>
          {drafts.map((row, index) => {
            const flagged = row.flag === 'unnamed' || row.flag === 'ambiguous';
            const notCounted = row.role === 'interviewer' || row.role === 'translator';
            const survey = notCounted
              ? 'Not counted'
              : row.editingSurvey
                ? null
                : row.surveyLabel || 'Pick a respondent →';
            return (
              <div
                key={row.id}
                className={flagged ? 'speaker-check-row flagged' : 'speaker-check-row'}
                role="row"
              >
                <span
                  role="cell"
                  className={flagged ? 'speaker-check-voice warn' : 'speaker-check-voice'}
                >
                  {row.voiceLabel}
                </span>
                <span role="cell" className="speaker-check-sample">
                  {row.sample_line ? `“${row.sample_line}”` : '—'}
                </span>
                <span role="cell">
                  <Input
                    className={flagged ? 'speaker-check-name warn' : 'speaker-check-name'}
                    value={row.name}
                    aria-label={`Name for ${row.voiceLabel}`}
                    onChange={event => {
                      const value = event.target.value;
                      setDrafts(current =>
                        current.map((item, i) =>
                          i === index
                            ? {
                                ...item,
                                name: value,
                                flag: undefined,
                              }
                            : item
                        )
                      );
                    }}
                  />
                </span>
                <span role="cell">
                  <ChoiceSelect
                    className="speaker-check-role"
                    value={row.role}
                    noun="role"
                    aria-label={`Role for ${row.voiceLabel}`}
                    options={ROLE_OPTIONS}
                    onValueChange={value => {
                      setDrafts(current =>
                        current.map((item, i) =>
                          i === index
                            ? {
                                ...item,
                                role: value,
                                surveyLabel:
                                  value === 'interviewer' || value === 'translator'
                                    ? 'Not counted'
                                    : item.surveyLabel === 'Not counted'
                                      ? 'Pick a respondent →'
                                      : item.surveyLabel,
                              }
                            : item
                        )
                      );
                    }}
                  />
                </span>
                <span
                  role="cell"
                  className={
                    survey && String(survey).startsWith('Pick')
                      ? 'speaker-check-survey action'
                      : 'speaker-check-survey'
                  }
                >
                  {notCounted ? (
                    'Not counted'
                  ) : row.editingSurvey ? (
                    <span className="speaker-check-survey-edit">
                      <Input
                        className="speaker-check-name"
                        value={row.linkRespondentId}
                        placeholder="Respondent ID"
                        aria-label={`Survey respondent ID for ${row.voiceLabel}`}
                        onChange={event => {
                          const value = event.target.value;
                          setDrafts(current =>
                            current.map((item, i) =>
                              i === index ? { ...item, linkRespondentId: value } : item
                            )
                          );
                        }}
                      />
                      <Input
                        className="speaker-check-name"
                        value={row.email}
                        placeholder="Email"
                        aria-label={`Email for ${row.voiceLabel}`}
                        onChange={event => {
                          const value = event.target.value;
                          setDrafts(current =>
                            current.map((item, i) =>
                              i === index ? { ...item, email: value } : item
                            )
                          );
                        }}
                      />
                      <ChoiceSelect
                        className="speaker-check-age"
                        value={row.ageBand}
                        noun="age band"
                        aria-label={`Age band for ${row.voiceLabel}`}
                        options={AGE_OPTIONS}
                        onValueChange={value => {
                          setDrafts(current =>
                            current.map((item, i) =>
                              i === index ? { ...item, ageBand: value } : item
                            )
                          );
                        }}
                      />
                    </span>
                  ) : (
                    <Button
                      type="button"
                      className={
                        String(survey).startsWith('Pick') || String(survey).startsWith('Segments')
                          ? 'speaker-check-survey-btn action'
                          : 'speaker-check-survey-btn'
                      }
                      onClick={() =>
                        setDrafts(current =>
                          current.map((item, i) =>
                            i === index ? { ...item, editingSurvey: true } : item
                          )
                        )
                      }
                    >
                      {survey}
                    </Button>
                  )}
                </span>
                <span role="cell" className="speaker-check-talk">
                  {talkShareLabel(row.talk_share)}
                </span>
              </div>
            );
          })}
        </div>

        <p className="speaker-check-note">
          Group answers count once per person, not once per group. Interviewer and translator turns
          stay context only. Unmatched people can set Age band by hand.
        </p>

        {error ? (
          <p className="flow-error" style={{ margin: '8px 24px 0' }}>
            {error}
          </p>
        ) : null}

        <div className="speaker-check-foot">
          <span className="flow-muted">{footer}</span>
          <span className="speaker-check-actions">
            <Button
              type="button"
              className="flow-btn"
              disabled={busy}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              className="sources-ink"
              disabled={busy || !drafts.length}
              onClick={() => void save()}
            >
              Save speakers
            </Button>
          </span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
