'use client';

import { useEffect, useMemo, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { ChoiceSelect } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { flowJson } from '@/lib/flow-api';
import './interviews-transcribe-options.css';

export type TranscriptionLanguageOption = { id: string; label: string };

export type TranscriptionOptionsState = {
  language?: string;
  expected_speakers?: number;
  keyterms?: string[];
  translate_to_english?: boolean;
};

export type TranscriptionOptionsPayload = {
  languages?: TranscriptionLanguageOption[];
  options?: TranscriptionOptionsState;
  region?: string;
  region_label?: string;
  region_banner?: string;
  region_hint?: string;
  redo_note?: string;
};

export type TranscribeOptionsConfirm = {
  language: string;
  expectedSpeakers: number;
  keyterms: string[];
};

const FALLBACK_LANGUAGES: TranscriptionLanguageOption[] = [
  { id: 'auto', label: 'Detect, per file' },
  { id: 'multi', label: 'Multi-language' },
  { id: 'en', label: 'English' },
  { id: 'fr', label: 'French' },
  { id: 'de', label: 'German' },
  { id: 'es', label: 'Spanish' },
];

export function defaultTranscriptionOptionsPayload(): TranscriptionOptionsPayload {
  return {
    languages: FALLBACK_LANGUAGES,
    options: {
      language: 'auto',
      expected_speakers: 2,
      keyterms: [],
      translate_to_english: true,
    },
    region: 'EU',
    region_label: 'European Union',
    region_banner: 'Audio is processed in: European Union',
    region_hint: 'checked again before sending',
    redo_note: 'Redo replaces transcript and speakers',
  };
}

export function formatDurationLabel(totalSeconds: number): string {
  const seconds = Math.max(0, Math.round(totalSeconds || 0));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (hours > 0) return `${hours} h ${String(minutes).padStart(2, '0')} min`;
  if (minutes > 0) return `${minutes} min`;
  return `${seconds}s`;
}

export function TranscribeOptionsDialog({
  open,
  onOpenChange,
  projectId,
  fileCount,
  durationSeconds = 0,
  mode = 'transcribe',
  privacyTranslateOn = true,
  privacyRedactOn = true,
  privacyFileCodesOn = false,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  fileCount: number;
  durationSeconds?: number;
  mode?: 'transcribe' | 'redo';
  privacyTranslateOn?: boolean;
  privacyRedactOn?: boolean;
  privacyFileCodesOn?: boolean;
  onConfirm: (next: TranscribeOptionsConfirm) => void | Promise<void>;
}) {
  const [payload, setPayload] = useState<TranscriptionOptionsPayload>(
    defaultTranscriptionOptionsPayload()
  );
  const [language, setLanguage] = useState('auto');
  const [speakers, setSpeakers] = useState('2');
  const [keyterms, setKeyterms] = useState<string[]>([]);
  const [draftTerm, setDraftTerm] = useState('');
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !projectId) return;
    setError(null);
    void flowJson<TranscriptionOptionsPayload>(
      `/api/projects/${projectId}/interviews/transcription-options`
    )
      .then(page => {
        const next = { ...defaultTranscriptionOptionsPayload(), ...page };
        setPayload(next);
        setLanguage(String(next.options?.language || 'auto'));
        setSpeakers(String(next.options?.expected_speakers ?? 2));
        setKeyterms([...(next.options?.keyterms || [])]);
      })
      .catch(() => {
        const fallback = defaultTranscriptionOptionsPayload();
        setPayload(fallback);
        setLanguage('auto');
        setSpeakers('2');
        setKeyterms([]);
      });
  }, [open, projectId]);

  const languages = payload.languages?.length ? payload.languages : FALLBACK_LANGUAGES;
  const regionBanner = payload.region_banner || 'Audio is processed in: European Union';
  const regionHint = payload.region_hint || 'checked again before sending';
  const summary = useMemo(() => {
    const countLabel = `${fileCount} file${fileCount === 1 ? '' : 's'} selected`;
    if (durationSeconds > 0) return `${countLabel} · ${formatDurationLabel(durationSeconds)}`;
    return countLabel;
  }, [durationSeconds, fileCount]);

  const addTerm = () => {
    const term = draftTerm.trim();
    if (!term) {
      setAdding(false);
      return;
    }
    setKeyterms(current =>
      current.some(item => item.toLowerCase() === term.toLowerCase()) ? current : [...current, term]
    );
    setDraftTerm('');
    setAdding(false);
  };

  const confirm = async () => {
    setBusy(true);
    setError(null);
    const expectedSpeakers = Math.max(1, Math.min(20, Number(speakers) || 2));
    try {
      await flowJson(`/api/projects/${projectId}/interviews/transcription-options`, {
        method: 'PATCH',
        body: JSON.stringify({
          language,
          expected_speakers: expectedSpeakers,
          keyterms,
        }),
      });
      await onConfirm({ language, expectedSpeakers, keyterms });
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save transcription options.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="tx-options-dialog"
        data-testid="transcribe-options-dialog"
        aria-describedby="tx-options-region"
      >
        <div className="tx-options-head">
          <span className="tx-options-kicker">{summary}</span>
          <DialogTitle className="tx-options-title">
            {mode === 'redo' ? 'Redo transcription' : 'Transcribe'}
          </DialogTitle>
          <DialogDescription className="sr-only">
            Choose language, speakers and keyterms before audio is sent. Processing region is shown
            before you continue.
          </DialogDescription>
        </div>
        <div className="tx-options-body">
          <div className="tx-options-row">
            <label className="tx-options-field">
              <span className="tx-options-label">Language</span>
              <ChoiceSelect
                aria-label="Language"
                value={language}
                onValueChange={setLanguage}
                options={languages.map(item => ({ value: item.id, label: item.label }))}
              />
            </label>
            <label className="tx-options-field tx-options-field-speakers">
              <span className="tx-options-label">Speakers</span>
              <Input
                className="tx-options-input"
                type="number"
                min={1}
                max={20}
                value={speakers}
                aria-label="Expected speakers"
                onChange={event => setSpeakers(event.target.value)}
              />
            </label>
          </div>
          <div className="tx-options-field">
            <span className="tx-options-label">Keyterms · saved for this project</span>
            <div className="tx-options-chips" data-testid="tx-options-keyterms">
              {keyterms.map(term => (
                <span key={term} className="tx-options-chip">
                  {term}
                  <Button
                    type="button"
                    aria-label={`Remove ${term}`}
                    onClick={() => setKeyterms(current => current.filter(item => item !== term))}
                  >
                    ×
                  </Button>
                </span>
              ))}
              {adding ? (
                <Input
                  className="tx-options-add-input"
                  value={draftTerm}
                  aria-label="New keyterm"
                  autoFocus
                  onChange={event => setDraftTerm(event.target.value)}
                  onBlur={addTerm}
                  onKeyDown={event => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      addTerm();
                    }
                    if (event.key === 'Escape') {
                      setDraftTerm('');
                      setAdding(false);
                    }
                  }}
                />
              ) : (
                <Button type="button" className="tx-options-add" onClick={() => setAdding(true)}>
                  + add
                </Button>
              )}
            </div>
          </div>
          <div className="tx-options-flags">
            <div className="tx-options-flag">
              <span>Translate to English after</span>
              <span className={privacyTranslateOn ? 'tx-options-flag-on' : 'tx-options-flag-off'}>
                {privacyTranslateOn ? 'On' : 'Off'}
              </span>
            </div>
            <div className="tx-options-flag">
              <span>Redact names, ages, gender, sexuality</span>
              <span className={privacyRedactOn ? 'tx-options-flag-on' : 'tx-options-flag-off'}>
                {privacyRedactOn ? 'On · project policy' : 'Off'}
              </span>
            </div>
            <div className="tx-options-flag">
              <span>Anonymised speaker names from file codes</span>
              <span className={privacyFileCodesOn ? 'tx-options-flag-on' : 'tx-options-flag-off'}>
                {privacyFileCodesOn ? 'On' : 'Off'}
              </span>
            </div>
          </div>
          <div className="tx-options-region" id="tx-options-region" data-testid="tx-options-region">
            <span className="tx-options-region-main">{regionBanner}</span>
            <span className="tx-options-region-hint">{regionHint}</span>
          </div>
          {error ? <p className="flow-muted">{error}</p> : null}
        </div>
        <div className="tx-options-foot">
          <span className="tx-options-note">
            {mode === 'redo'
              ? payload.redo_note || 'Redo replaces transcript and speakers'
              : 'Options apply before audio is sent'}
          </span>
          <div className="tx-options-actions">
            <Button
              type="button"
              className="tx-options-cancel"
              onClick={() => onOpenChange(false)}
              disabled={busy}
            >
              Cancel
            </Button>
            <Button
              type="button"
              className="tx-options-continue"
              data-testid="tx-options-continue"
              disabled={busy || fileCount < 1}
              onClick={() => void confirm()}
            >
              {busy
                ? 'Saving…'
                : mode === 'redo'
                  ? fileCount > 1
                    ? `Redo ${fileCount} files`
                    : 'Continue'
                  : fileCount > 1
                    ? `Transcribe ${fileCount} files`
                    : 'Continue'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
