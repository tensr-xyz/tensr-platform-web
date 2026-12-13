'use client';
import { Button } from '@/components/ui/button';
import { cn } from '@/utils';

import './interviews-transcribe.css';

/** Beat atom Button `inline-flex` / `whitespace-nowrap` so dual columns stay on one row (C29). */
const SIDE_BY_SIDE_ROW =
  'interviews-side-by-side-row grid h-auto min-h-0 items-start justify-items-stretch whitespace-normal text-left';

export type TranscriptViewMode = 'original' | 'side_by_side' | 'english';

export type TranscriptionStage = {
  id: string;
  label: string;
  done?: boolean;
};

export type TranscriptionProgress = {
  job_id?: string | null;
  status?: string;
  phase?: string;
  progress_pct?: number;
  message?: string;
  region?: string;
  stages?: TranscriptionStage[];
  speakers_found?: number | null;
  language?: string;
};

export type DualPassage = {
  passage_id: string;
  speaker?: string;
  start?: string | null;
  text?: string;
  text_en?: string | null;
  section_id?: string | null;
  section_index?: number | null;
  section_title?: string | null;
};

export function isEnglishLanguageCode(code?: string | null): boolean {
  const raw = (code || '').trim().toLowerCase();
  return raw === 'en' || raw === 'eng' || raw === 'english';
}

/**
 * Offer Side by side / "English · machine translated" only when the source
 * language differs from English (target). Mirrored English text_en is not a
 * translation (QA 13 Dec C29/C5).
 */
export function offersMachineTranslation(
  language?: string | null,
  passages?: Array<{ text?: string; text_en?: string | null }>
): boolean {
  if (isEnglishLanguageCode(language)) return false;
  const rows = passages || [];
  const hasDistinct = rows.some(row => {
    const en = String(row.text_en || '').trim();
    if (!en) return false;
    return en !== String(row.text || '').trim();
  });
  if (hasDistinct) return true;
  const raw = (language || '').trim().toLowerCase();
  return Boolean(raw && raw !== 'und' && !isEnglishLanguageCode(raw));
}

export function passageSectionLabel(row: {
  section_index?: number | null;
  section_title?: string | null;
}): string | null {
  const title = String(row.section_title || '').trim();
  if (!title) return null;
  const index = row.section_index;
  if (index != null && Number.isFinite(Number(index))) {
    const prefix = String(index);
    return title.startsWith(prefix) ? title : `${prefix} · ${title}`;
  }
  return title;
}

export function languageLabel(code?: string | null): string {
  const raw = (code || '').trim().toLowerCase();
  if (!raw || isEnglishLanguageCode(raw)) return 'English';
  if (raw === 'fr' || raw === 'fra' || raw === 'french') return 'French';
  if (raw === 'es' || raw === 'spa' || raw === 'spanish') return 'Spanish';
  if (raw === 'de' || raw === 'deu' || raw === 'german') return 'German';
  if (raw === 'und') return 'Original';
  return raw.toUpperCase();
}

export function isMediaFilename(name: string): boolean {
  return /\.(mp3|wav|m4a|aac|flac|ogg|wma|aiff|aif|mp4|mov|webm|mkv|avi|m4v|mpeg|mpg)$/i.test(name);
}

export function isTranscriptFilename(name: string): boolean {
  return /\.(txt|vtt|docx)$/i.test(name);
}

export function progressHeadline(progress: TranscriptionProgress | null | undefined): string {
  if (!progress) return '';
  const pct = Math.max(0, Math.min(100, Number(progress.progress_pct) || 0));
  const speakers =
    progress.speakers_found != null ? ` · speakers found: ${progress.speakers_found}` : '';
  const region = progress.region || 'EU';
  if (progress.status === 'complete') {
    return `Ready · ${region} region${speakers}`;
  }
  if (progress.status === 'failed') {
    return `Transcription failed · ${region} region`;
  }
  if (progress.status === 'paused') {
    return `Paused · ${region} region`;
  }
  const phase =
    progress.phase === 'translate'
      ? 'Translating'
      : progress.message?.toLowerCase().includes('upload')
        ? 'Uploading'
        : 'Transcribing';
  return `${phase} ${pct}% · ${region} region${speakers}`;
}

export function stageState(
  stages: TranscriptionStage[] | undefined,
  progress: TranscriptionProgress | null | undefined
): Array<TranscriptionStage & { active: boolean }> {
  const list =
    stages && stages.length
      ? stages
      : [
          { id: 'uploaded', label: 'Uploaded', done: true },
          { id: 'transcribe', label: 'Transcribe', done: false },
          { id: 'translate', label: 'Translate to English', done: false },
        ];
  const phase = progress?.phase || '';
  return list.map(stage => ({
    ...stage,
    active:
      !stage.done &&
      ((phase === 'transcribe' && stage.id === 'transcribe') ||
        (phase === 'translate' && stage.id === 'translate') ||
        (phase === 'uploaded' && stage.id === 'uploaded')),
  }));
}

export function TranscriptionProgressBar({
  progress,
}: {
  progress: TranscriptionProgress | null | undefined;
}) {
  if (!progress) return null;
  const pct = Math.max(0, Math.min(100, Number(progress.progress_pct) || 0));
  const stages = stageState(progress.stages, progress);
  return (
    <div className="interviews-tx-progress" data-testid="interviews-tx-progress">
      <div className="interviews-tx-progress-top">
        <span>{progressHeadline(progress)}</span>
        <span>{progress.status === 'complete' ? 'Saved' : progress.message || ''}</span>
      </div>
      <div className="interviews-tx-bar" aria-hidden>
        <i style={{ width: `${pct}%` }} />
      </div>
      <div className="interviews-tx-stages">
        {stages.map(stage => (
          <span
            key={stage.id}
            data-done={stage.done || undefined}
            data-active={stage.active || undefined}
          >
            {stage.done ? '✓' : stage.active ? '●' : '○'} {stage.label}
          </span>
        ))}
      </div>
    </div>
  );
}

export function LanguageToggle({
  language,
  mode,
  onChange,
}: {
  language?: string | null;
  mode: TranscriptViewMode;
  onChange: (mode: TranscriptViewMode) => void;
}) {
  const original = languageLabel(language);
  return (
    <div className="interviews-lang-toggle" role="tablist" aria-label="Transcript language">
      <Button
        type="button"
        role="tab"
        data-active={mode === 'original'}
        aria-selected={mode === 'original'}
        onClick={() => onChange('original')}
      >
        {original}
      </Button>
      <Button
        type="button"
        role="tab"
        data-active={mode === 'side_by_side'}
        aria-selected={mode === 'side_by_side'}
        onClick={() => onChange('side_by_side')}
      >
        Side by side
      </Button>
      <Button
        type="button"
        role="tab"
        data-active={mode === 'english'}
        aria-selected={mode === 'english'}
        onClick={() => onChange('english')}
      >
        English
      </Button>
    </div>
  );
}

export function SideBySidePassages({
  passages,
  language,
  mode,
  activeId,
  onSelect,
}: {
  passages: DualPassage[];
  language?: string | null;
  mode: TranscriptViewMode;
  activeId?: string;
  onSelect: (id: string) => void;
}) {
  const originalLabel = `Original · ${languageLabel(language)}`;
  if (mode !== 'side_by_side') {
    return (
      <div
        className="interviews-side-by-side interviews-side-by-side-single"
        data-testid="interviews-transcript-view"
      >
        {passages.map(row => {
          const text =
            mode === 'english' ? row.text_en || row.text || '' : row.text || row.text_en || '';
          const section = passageSectionLabel(row);
          return (
            <Button
              key={row.passage_id}
              type="button"
              className={cn(SIDE_BY_SIDE_ROW, 'interviews-side-by-side-row-single')}
              data-active={row.passage_id === activeId}
              data-testid={`transcript-row-${row.passage_id}`}
              onClick={() => onSelect(row.passage_id)}
            >
              <span className="interviews-sbs-time">{row.start || '—'}</span>
              <span className="interviews-sbs-col">
                {section ? (
                  <span className="interviews-sbs-section" data-testid="passage-guide-section">
                    {section}
                  </span>
                ) : null}
                <span className="interviews-sbs-speaker">{row.speaker || 'Speaker'}</span>
                <span className="interviews-sbs-text">{text}</span>
              </span>
            </Button>
          );
        })}
      </div>
    );
  }
  return (
    <div className="interviews-side-by-side" data-testid="interviews-side-by-side">
      <div className="interviews-side-by-side-head">
        <span className="interviews-sbs-time">Time</span>
        <span className="interviews-sbs-col">{originalLabel}</span>
        <span className="interviews-sbs-gap" aria-hidden />
        <span className="interviews-sbs-col">English · machine translated</span>
      </div>
      <p className="interviews-sbs-note interviews-sbs-note-banner">
        Quotes show the {languageLabel(language)} with this English beneath
      </p>
      {passages.map(row => {
        const section = passageSectionLabel(row);
        return (
          <Button
            key={row.passage_id}
            type="button"
            className={SIDE_BY_SIDE_ROW}
            data-active={row.passage_id === activeId}
            data-testid={`transcript-row-${row.passage_id}`}
            onClick={() => onSelect(row.passage_id)}
          >
            <span className="interviews-sbs-time">{row.start || '—'}</span>
            <span className="interviews-sbs-col">
              {section ? (
                <span className="interviews-sbs-section" data-testid="passage-guide-section">
                  {section}
                </span>
              ) : null}
              <span className="interviews-sbs-speaker">{row.speaker || 'Speaker'}</span>
              <span className="interviews-sbs-text">
                {row.text || 'Passage text is not stored on this index.'}
              </span>
            </span>
            <span className="interviews-sbs-gap" aria-hidden />
            <span className="interviews-sbs-col">
              <span className="interviews-sbs-speaker">{row.speaker || 'Speaker'}</span>
              <span className="interviews-sbs-text">
                {row.text_en || row.text || 'Passage text is not stored on this index.'}
              </span>
            </span>
          </Button>
        );
      })}
    </div>
  );
}
