'use client';

import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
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
};

export type SpeakerCheckInterview = {
  id: string;
  filename?: string;
  speakers?: SpeakerCheckVoice[];
  speakers_found?: string;
  status?: string;
  status_label?: string;
  language?: string;
  passage_count?: number;
};

const ROLE_OPTIONS = [
  { value: 'interviewer', label: 'Interviewer' },
  { value: 'participant', label: 'Participant' },
  { value: 'translator', label: 'Translator' },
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

type DraftVoice = {
  id: string;
  voiceLabel: string;
  name: string;
  role: string;
  flag?: string;
  sample_line: string;
  talk_share?: number;
};

/** Paper I4 · Interviews · Speaker check — rename in place + set roles. */
export function SpeakerCheckDialog({
  projectId,
  interview,
  open,
  onOpenChange,
  onSaved,
}: {
  projectId: string;
  interview: SpeakerCheckInterview | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved?: (interview: SpeakerCheckInterview) => void;
}) {
  const [drafts, setDrafts] = useState<DraftVoice[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !interview) return;
    const rows = (interview.speakers || []).map((speaker, index) => {
      const id = String(speaker.id || `v${index + 1}`);
      const name = String(speaker.name || `Speaker ${index + 1}`);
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
      const response = await flowFetch(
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
      if (!response.ok) {
        throw new Error((await response.text()) || 'Could not save speakers');
      }
      const payload = (await response.json()) as { interview?: SpeakerCheckInterview };
      if (!payload.interview) throw new Error('No interview returned');
      onSaved?.(payload.interview);
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save speakers');
    } finally {
      setBusy(false);
    }
  };

  const meta = [interview?.filename, interview?.speakers_found].filter(Boolean).join(' · ');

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
            We found {voiceCount} voice{voiceCount === 1 ? '' : 's'}. Name each person and set their
            role so the group keeps one participant per speaker.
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
            const survey =
              row.role === 'interviewer' || row.role === 'translator'
                ? 'Not counted'
                : 'Pick a respondent →';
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
                  <input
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
                        current.map((item, i) => (i === index ? { ...item, role: value } : item))
                      );
                    }}
                  />
                </span>
                <span
                  role="cell"
                  className={
                    survey.startsWith('Pick')
                      ? 'speaker-check-survey action'
                      : 'speaker-check-survey'
                  }
                >
                  {survey}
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
          stay context only.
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
