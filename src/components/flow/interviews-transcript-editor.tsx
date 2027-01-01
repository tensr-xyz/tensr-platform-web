'use client';

import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { flowJson } from '@/lib/flow-api';
import { saveBlobFile } from '@/lib/save-blob';
import { InterviewsMediaPlayer } from '@/components/flow/interviews-media-player';
import './interviews-transcript-editor.css';
import './interviews-transcript-quality.css';

export type EditorPassage = {
  passage_id: string;
  speaker?: string;
  start?: string | null;
  end?: string | null;
  text?: string;
  text_en?: string | null;
};

export type QualityWord = {
  text: string;
  confidence?: number;
  passage_id?: string;
  index?: number;
};

export type QualityCorrection = {
  id: string;
  kind?: string;
  before?: string;
  after?: string;
  passage_id?: string;
  clock?: string | null;
  undone?: boolean;
};

export type QualityPayload = {
  low_confidence_words?: QualityWord[];
  low_confidence_count?: number;
  corrections?: QualityCorrection[];
  correction_count?: number;
  keyterms?: string[];
  legend?: { low_confidence?: string; corrected?: string };
};

export type ScrubSegment = {
  section_id?: string | null;
  title: string;
  start_frac: number;
  end_frac: number;
  start_seconds?: number;
  passage_ids?: string[];
};

export type EditorHighlight = {
  id?: string;
  passage_id: string;
  quote?: string;
  note?: string;
  author?: string;
};

export type EditorPayload = {
  codes?: Array<{ passage_id?: string; code?: string; text_hash?: string }>;
  highlights?: EditorHighlight[];
  scrub?: { duration_seconds?: number; segments?: ScrubSegment[] };
  speakers?: string[];
};

type ExportJob = {
  job_id?: string;
  status?: string;
  download_url?: string;
  filename?: string;
  error?: string;
  message?: string;
};

async function finishedExportJob(projectId: string, path: string): Promise<ExportJob> {
  const started = await flowJson<ExportJob>(path);
  const jobId = String(started.job_id || '').trim();
  if (!jobId) throw new Error(started.message || 'The export did not start.');
  if (String(started.status || '').toLowerCase() === 'failed') {
    throw new Error(started.error || started.message || 'Export failed.');
  }
  if (
    started.download_url &&
    ['complete', 'done', 'ready'].includes(String(started.status || '').toLowerCase())
  ) {
    return started;
  }
  for (let i = 0; i < 40; i += 1) {
    const job = await flowJson<ExportJob>(
      `/api/projects/${encodeURIComponent(projectId)}/jobs/${encodeURIComponent(jobId)}`
    );
    const status = String(job.status || '').toLowerCase();
    if (status === 'failed') throw new Error(job.error || job.message || 'Export failed.');
    if (job.download_url && ['complete', 'done', 'ready', ''].includes(status)) return job;
    if (['complete', 'done', 'ready'].includes(status) && !job.download_url) {
      throw new Error('The export finished without a file.');
    }
    await new Promise(resolve => setTimeout(resolve, 150));
  }
  throw new Error('The export is still running. Try again.');
}

async function downloadTranscriptExport(
  projectId: string,
  path: string,
  filename: string
): Promise<void> {
  const job = await finishedExportJob(projectId, path);
  const url = String(job.download_url || '').trim();
  if (!url) throw new Error('The export finished without a file.');
  const response = await fetch(url);
  if (!response.ok) throw new Error('The download failed. Try again.');
  const blob = await response.blob();
  if (!blob.size) throw new Error('The download came back empty. Try again.');
  saveBlobFile(blob, job.filename || filename);
}

export function formatPlayhead(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds || 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function parseClock(value?: string | null): number | null {
  if (!value) return null;
  const parts = String(value).split(':').map(Number);
  if (parts.some(n => Number.isNaN(n))) return null;
  if (parts.length === 3) return parts[0]! * 3600 + parts[1]! * 60 + parts[2]!;
  if (parts.length === 2) return parts[0]! * 60 + parts[1]!;
  return null;
}

export function activePassageAt(
  passages: EditorPassage[],
  seconds: number
): EditorPassage | undefined {
  let best: EditorPassage | undefined;
  let bestStart = -1;
  for (const row of passages) {
    const start = parseClock(row.start);
    const end = parseClock(row.end);
    if (start == null) continue;
    if (end != null) {
      if (start <= seconds && seconds <= end) return row;
    } else if (start <= seconds && start >= bestStart) {
      bestStart = start;
      best = row;
    }
  }
  return best;
}

function isResearcherLabel(speaker: string): boolean {
  const lower = speaker.toLowerCase();
  return (
    lower.includes('researcher') || lower.includes('moderator') || lower.includes('interviewer')
  );
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Mark low-confidence and corrected spans for the L2 transcript review view. */
export function renderQualityHtml(
  text: string,
  opts: { lowWords?: string[]; fixedPhrases?: string[] }
): string {
  let html = escapeHtml(text || '');
  const fixed = [...new Set((opts.fixedPhrases || []).filter(Boolean))].sort(
    (a, b) => b.length - a.length
  );
  for (const phrase of fixed) {
    const needle = escapeHtml(phrase);
    if (!needle) continue;
    html = html.split(needle).join(`<mark class="tx-fixed">${needle}</mark>`);
  }
  const lows = [...new Set((opts.lowWords || []).filter(Boolean))].sort(
    (a, b) => b.length - a.length
  );
  for (const word of lows) {
    const needle = escapeHtml(word);
    if (!needle) continue;
    const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(`(^|[^\\w])(${escaped})(?![\\w])`, 'gi');
    html = html.replace(pattern, '$1<mark class="tx-low-conf">$2</mark>');
  }
  return html;
}

export function correctionKindLabel(kind?: string): string {
  const value = (kind || '').toLowerCase();
  if (value === 'keyterm') return 'keyterm';
  if (value === 'acronym') return 'acronym';
  if (value === 'repeated') return 'repeated text';
  return value || 'correction';
}

export function InterviewsTranscriptEditor({
  projectId,
  interviewId,
  title,
  language,
  passages,
  onSaved,
  onClose,
  onRedo,
  hasMedia = false,
}: {
  projectId: string;
  interviewId: string;
  title: string;
  language?: string;
  passages: EditorPassage[];
  onSaved?: () => void;
  onClose?: () => void;
  onRedo?: () => void;
  hasMedia?: boolean;
}) {
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [speakers, setSpeakers] = useState<Record<string, string>>({});
  const [activeId, setActiveId] = useState(passages[0]?.passage_id || '');
  const [playhead, setPlayhead] = useState(0);
  const [playNonce, setPlayNonce] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [payload, setPayload] = useState<EditorPayload | null>(null);
  const [selection, setSelection] = useState('');
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [quality, setQuality] = useState<QualityPayload | null>(null);
  const [qualityBusy, setQualityBusy] = useState(false);

  useEffect(() => {
    const nextText: Record<string, string> = {};
    const nextSpeakers: Record<string, string> = {};
    for (const row of passages) {
      nextText[row.passage_id] = row.text || '';
      nextSpeakers[row.passage_id] = row.speaker || 'Speaker';
    }
    setDrafts(nextText);
    setSpeakers(nextSpeakers);
    setActiveId(passages[0]?.passage_id || '');
    setDirty(false);
    setMessage('');
  }, [passages]);

  const loadEditor = () => {
    void flowJson<EditorPayload>(`/api/projects/${projectId}/interviews/${interviewId}/editor`)
      .then(page => setPayload(page))
      .catch(() => setPayload({ highlights: [], scrub: { segments: [] } }));
  };

  const loadQuality = () => {
    void flowJson<QualityPayload>(`/api/projects/${projectId}/interviews/${interviewId}/quality`)
      .then(page => setQuality(page))
      .catch(() => setQuality({ low_confidence_words: [], corrections: [], correction_count: 0 }));
  };

  useEffect(() => {
    loadEditor();
    loadQuality();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, interviewId]);

  const scrub = payload?.scrub?.segments || [];
  const highlights = payload?.highlights || [];
  const duration = payload?.scrub?.duration_seconds || 0;
  const activeSpeaker = useMemo(() => activePassageAt(passages, playhead), [passages, playhead]);
  const lowWords = quality?.low_confidence_words || [];
  const corrections = quality?.corrections || [];
  const activeCorrections = corrections.filter(row => !row.undone);
  const fixedByPassage = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const row of activeCorrections) {
      const pid = row.passage_id || '';
      if (!pid || !row.after) continue;
      if (!map[pid]) map[pid] = [];
      map[pid]!.push(row.after);
    }
    return map;
  }, [activeCorrections]);
  const lowByPassage = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const row of lowWords) {
      const pid = row.passage_id || '';
      if (!pid || !row.text) continue;
      if (!map[pid]) map[pid] = [];
      map[pid]!.push(row.text);
    }
    return map;
  }, [lowWords]);

  const markDirty = () => {
    setDirty(true);
    setMessage('');
  };

  const jumpToSpeaker = () => {
    if (!activeSpeaker) return;
    setActiveId(activeSpeaker.passage_id);
    const start = parseClock(activeSpeaker.start);
    if (start != null) setPlayhead(start);
  };

  const hoverPlay = (row: EditorPassage) => {
    setActiveId(row.passage_id);
    const start = parseClock(row.start);
    if (start != null) setPlayhead(start);
    setPlayNonce(current => current + 1);
  };

  const changeSpeaker = (passageId: string, scope: 'turn' | 'file') => {
    const current = speakers[passageId] || 'Speaker';
    const next = window.prompt(
      scope === 'file'
        ? 'Rename this speaker across the whole file'
        : 'Rename speaker for this turn',
      current
    );
    if (!next || !next.trim() || next.trim() === current) return;
    if (scope === 'file') {
      setSpeakers(prev => {
        const out = { ...prev };
        for (const [id, name] of Object.entries(out)) {
          if (name === current) out[id] = next.trim();
        }
        return out;
      });
    } else {
      setSpeakers(prev => ({ ...prev, [passageId]: next.trim() }));
    }
    markDirty();
  };

  const saveEdits = async () => {
    setSaving(true);
    setError(null);
    try {
      const text_edits = passages
        .filter(row => (drafts[row.passage_id] || '') !== (row.text || ''))
        .map(row => ({ passage_id: row.passage_id, text: drafts[row.passage_id] || '' }));
      const speaker_edits = passages
        .filter(row => (speakers[row.passage_id] || '') !== (row.speaker || 'Speaker'))
        .map(row => ({
          passage_id: row.passage_id,
          speaker: speakers[row.passage_id] || 'Speaker',
          scope: 'turn' as const,
        }));
      const result = await flowJson<{
        message?: string;
        rechecked_passage_ids?: string[];
      }>(`/api/projects/${projectId}/interviews/${interviewId}/edits`, {
        method: 'PATCH',
        body: JSON.stringify({ text_edits, speaker_edits }),
      });
      setDirty(false);
      setMessage(
        result.message ||
          (result.rechecked_passage_ids?.length
            ? `${result.rechecked_passage_ids.length} passage re-checked · others untouched`
            : 'Saved')
      );
      loadEditor();
      onSaved?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Edits did not save.');
    } finally {
      setSaving(false);
    }
  };

  const discard = () => {
    const nextText: Record<string, string> = {};
    const nextSpeakers: Record<string, string> = {};
    for (const row of passages) {
      nextText[row.passage_id] = row.text || '';
      nextSpeakers[row.passage_id] = row.speaker || 'Speaker';
    }
    setDrafts(nextText);
    setSpeakers(nextSpeakers);
    setDirty(false);
    setMessage('');
    onClose?.();
  };

  const addHighlight = async () => {
    if (!activeId || !selection.trim()) return;
    try {
      await flowJson(`/api/projects/${projectId}/interviews/${interviewId}/highlights`, {
        method: 'POST',
        body: JSON.stringify({
          passage_id: activeId,
          quote: selection.trim(),
          note: noteText.trim() || 'Highlight',
          author: 'You',
        }),
      });
      setNoteOpen(false);
      setNoteText('');
      setSelection('');
      loadEditor();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Highlight did not save.');
    }
  };

  const baseExport = `/api/projects/${projectId}/interviews/${interviewId}/export`;

  const runExport = async (kind: 'docx' | 'srt' | 'summary' | 'zip') => {
    setError(null);
    try {
      const filenames: Record<typeof kind, string> = {
        docx: `${title || 'transcript'}.docx`,
        srt: `${title || 'transcript'}.srt`,
        summary: `${title || 'transcript'}-summary.docx`,
        zip: 'transcript.zip',
      };
      await downloadTranscriptExport(projectId, `${baseExport}/${kind}`, filenames[kind]);
      setMessage(
        kind === 'zip'
          ? 'Downloaded zip with every language'
          : kind === 'summary'
            ? 'Downloaded summary'
            : kind === 'srt'
              ? 'Downloaded .srt'
              : 'Downloaded Word with timestamps'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed.');
    }
  };

  const copyTranscript = async () => {
    setError(null);
    try {
      const job = await finishedExportJob(projectId, `${baseExport}/copy`);
      const url = String(job.download_url || '').trim();
      if (!url) throw new Error('Copy finished without text.');
      const response = await fetch(url);
      if (!response.ok) throw new Error('Copy failed.');
      const text = await response.text();
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      }
      setMessage('Copied transcript to clipboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Copy failed.');
    }
  };

  const runCorrection = async () => {
    setQualityBusy(true);
    setError(null);
    try {
      const result = await flowJson<QualityPayload & { message?: string }>(
        `/api/projects/${projectId}/interviews/${interviewId}/quality/correct`,
        { method: 'POST' }
      );
      setQuality(prev => ({
        ...(prev || {}),
        ...result,
        corrections: result.corrections?.length
          ? [...(result.corrections || []), ...(prev?.corrections || []).filter(row => row.undone)]
          : result.corrections || prev?.corrections || [],
      }));
      loadQuality();
      setMessage(result.message || 'Correction pass finished');
      onSaved?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Correction pass failed.');
    } finally {
      setQualityBusy(false);
    }
  };

  const undoOne = async (correctionId: string) => {
    setQualityBusy(true);
    setError(null);
    try {
      const result = await flowJson<{
        restored?: string;
        quality?: QualityPayload;
      }>(`/api/projects/${projectId}/interviews/${interviewId}/quality/undo`, {
        method: 'POST',
        body: JSON.stringify({ correction_id: correctionId }),
      });
      if (result.quality) setQuality(result.quality);
      else loadQuality();
      setMessage(
        result.restored ? `Undid correction · restored “${result.restored}”` : 'Undid correction'
      );
      onSaved?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Undo failed.');
    } finally {
      setQualityBusy(false);
    }
  };

  return (
    <div className="tx-editor" data-testid="transcript-editor">
      <aside className="tx-editor-media">
        <div className="tx-editor-player" data-testid="tx-editor-player">
          {title} · {formatPlayhead(playhead)}
          {duration ? ` / ${formatPlayhead(duration)}` : ''}
        </div>
        <InterviewsMediaPlayer
          projectId={projectId}
          interviewId={interviewId}
          hasMedia={hasMedia}
          seekSeconds={playhead}
          playNonce={playNonce}
        />
        <div>
          <div className="tx-editor-scrub-label">Scrub bar · split by guide section</div>
          <div
            className="tx-editor-scrub"
            data-testid="tx-editor-scrub"
            role="group"
            aria-label="Scrub by guide section"
          >
            {(scrub.length ? scrub : [{ title: 'Transcript', start_frac: 0, end_frac: 1 }]).map(
              (seg, index) => {
                const width = Math.max(
                  6,
                  Math.round(((seg.end_frac || 0) - (seg.start_frac || 0)) * 100)
                );
                return (
                  <Button
                    key={`${seg.title}-${index}`}
                    type="button"
                    className="tx-editor-scrub-seg"
                    style={{ flexGrow: Math.max(1, width) }}
                    title={seg.title}
                    onClick={() => {
                      const firstId = seg.passage_ids?.[0];
                      const first = firstId
                        ? passages.find(row => row.passage_id === firstId)
                        : undefined;
                      const fromPassage = first ? parseClock(first.start) : null;
                      const seconds =
                        fromPassage ?? seg.start_seconds ?? (seg.start_frac || 0) * (duration || 1);
                      setPlayhead(seconds);
                      if (firstId) setActiveId(firstId);
                      else {
                        const hit = activePassageAt(passages, seconds);
                        if (hit) setActiveId(hit.passage_id);
                      }
                    }}
                  />
                );
              }
            )}
          </div>
          <div className="tx-editor-scrub-titles">
            {(scrub.length ? scrub : [{ title: 'Transcript' }]).map((seg, index) => (
              <span key={`t-${seg.title}-${index}`}>{seg.title}</span>
            ))}
          </div>
        </div>
        <div className="tx-editor-highlights" data-testid="tx-editor-highlights">
          <div className="tx-editor-highlights-head">
            Highlights and notes · {highlights.length}
          </div>
          {highlights.length ? (
            highlights.map(row => (
              <div key={row.id || `${row.passage_id}-${row.quote}`} className="tx-editor-highlight">
                <q>{row.quote || '…'}</q>
                <span>
                  {row.author || 'You'} · {row.note || ''}
                </span>
              </div>
            ))
          ) : (
            <p className="tx-editor-scrub-label">Select text in a turn, then Add note.</p>
          )}
        </div>
        <div className="tx-editor-export" data-testid="tx-editor-export">
          <div className="tx-editor-export-label">Export</div>
          <div className="tx-editor-export-row">
            <Button
              type="button"
              className="tx-editor-export-btn"
              onClick={() => void runExport('docx')}
            >
              Word with timestamps
            </Button>
            <Button
              type="button"
              className="tx-editor-export-btn"
              onClick={() => void runExport('srt')}
            >
              .srt
            </Button>
            <Button
              type="button"
              className="tx-editor-export-btn"
              onClick={() => void runExport('summary')}
            >
              Summary
            </Button>
            <Button
              type="button"
              className="tx-editor-export-btn"
              onClick={() => void copyTranscript()}
            >
              Copy
            </Button>
          </div>
          <div className="tx-editor-export-row">
            <Button
              type="button"
              className="tx-editor-export-btn"
              data-testid="tx-editor-export-zip"
              onClick={() => void runExport('zip')}
            >
              All files · zip, every language
            </Button>
          </div>
        </div>
      </aside>
      <div className="tx-editor-main-wrap">
        <div className="tx-editor-main">
          <div className="tx-editor-toolbar">
            <Button type="button" className="tx-editor-scrub-label" onClick={onClose}>
              ← Interviews
            </Button>
            <span className="tx-editor-toolbar-title">{title}</span>
            {dirty ? <span className="tx-editor-badge">Editing</span> : null}
            <span className="tx-editor-toolbar-meta">
              Language: {language || 'English'}
              {onRedo ? (
                <>
                  {' '}
                  ·{' '}
                  <Button type="button" onClick={onRedo}>
                    Redo transcription
                  </Button>
                </>
              ) : null}
            </span>
            <div className="tx-editor-quality-bar" data-testid="tx-editor-quality-bar">
              <Button
                type="button"
                className="tx-editor-quality-btn"
                data-tone="warn"
                data-testid="tx-words-to-check"
              >
                {lowWords.length} word{lowWords.length === 1 ? '' : 's'} to check
              </Button>
              <Button
                type="button"
                className="tx-editor-quality-btn"
                data-tone="accent"
                data-testid="tx-run-correction"
                disabled={qualityBusy}
                onClick={() => void runCorrection()}
              >
                {qualityBusy ? 'Correcting…' : 'Run AI correction'}
              </Button>
            </div>
          </div>
          <div className="tx-editor-turns">
            {passages.map(row => {
              const speaker = speakers[row.passage_id] || row.speaker || 'Speaker';
              const changedText = (drafts[row.passage_id] || '') !== (row.text || '');
              const richHtml = renderQualityHtml(drafts[row.passage_id] || '', {
                lowWords: lowByPassage[row.passage_id] || [],
                fixedPhrases: fixedByPassage[row.passage_id] || [],
              });
              return (
                <div
                  key={row.passage_id}
                  className="tx-editor-turn"
                  data-active={row.passage_id === activeId}
                  data-testid={`tx-turn-${row.passage_id}`}
                  onMouseEnter={() => hoverPlay(row)}
                  onClick={() => setActiveId(row.passage_id)}
                >
                  <div className="tx-editor-stamp">
                    <span>{row.start || '—'}</span>
                    <span className="tx-editor-play" aria-hidden>
                      ▶ play
                    </span>
                  </div>
                  <div className="tx-editor-turn-body">
                    <div className="tx-editor-speaker-row">
                      <Button
                        type="button"
                        className="tx-editor-speaker"
                        data-role={isResearcherLabel(speaker) ? 'researcher' : 'participant'}
                        onClick={event => {
                          event.stopPropagation();
                          changeSpeaker(row.passage_id, 'turn');
                        }}
                      >
                        {speaker} ▾
                      </Button>
                      {row.passage_id === activeId ? (
                        <span className="tx-editor-speaker-scope">
                          <Button
                            type="button"
                            onClick={event => {
                              event.stopPropagation();
                              changeSpeaker(row.passage_id, 'turn');
                            }}
                          >
                            This turn only
                          </Button>
                          {' / '}
                          <Button
                            type="button"
                            onClick={event => {
                              event.stopPropagation();
                              changeSpeaker(row.passage_id, 'file');
                            }}
                          >
                            Whole file
                          </Button>
                        </span>
                      ) : null}
                    </div>
                    {(lowByPassage[row.passage_id]?.length ||
                      fixedByPassage[row.passage_id]?.length) &&
                    !changedText ? (
                      <div
                        className="tx-editor-rich"
                        data-testid={`tx-rich-${row.passage_id}`}
                        dangerouslySetInnerHTML={{ __html: richHtml }}
                      />
                    ) : null}
                    <Textarea
                      className="tx-editor-text"
                      aria-label={`Passage text ${row.start || row.passage_id}`}
                      value={drafts[row.passage_id] || ''}
                      onChange={event => {
                        setDrafts(prev => ({ ...prev, [row.passage_id]: event.target.value }));
                        markDirty();
                      }}
                      onSelect={event => {
                        const el = event.currentTarget;
                        const selected = el.value.slice(el.selectionStart, el.selectionEnd);
                        if (selected.trim()) setSelection(selected.trim());
                      }}
                    />
                    {changedText ? (
                      <div className="tx-editor-hint">
                        Text changed · codes on this passage re-checked on save, others untouched
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="tx-editor-quality-legend" data-testid="tx-quality-legend">
            <span>
              {quality?.legend?.low_confidence || 'Underlined = low confidence, check it'}
            </span>
            <span>
              {quality?.legend?.corrected || 'Green = fixed by the correction pass, see log'}
            </span>
            {quality?.keyterms?.length ? (
              <span>Keyterms used: {quality.keyterms.join(', ')}</span>
            ) : null}
          </div>
          {selection ? (
            <div className="tx-editor-selection" data-testid="tx-editor-selection">
              <span>Selected text:</span>
              <Button type="button" onClick={() => setNoteOpen(true)}>
                Highlight
              </Button>
              <Button type="button" onClick={() => setNoteOpen(true)}>
                Add note
              </Button>
            </div>
          ) : null}
          {noteOpen ? (
            <div className="tx-editor-selection" style={{ background: '#333' }}>
              <Input
                aria-label="Highlight note"
                value={noteText}
                onChange={event => setNoteText(event.target.value)}
                placeholder="Note for this highlight"
                style={{ flex: 1, background: 'transparent', border: 0, color: '#fff' }}
              />
              <Button type="button" onClick={() => void addHighlight()}>
                Save note
              </Button>
            </div>
          ) : null}
          {message ? (
            <p
              className="tx-editor-hint"
              style={{ padding: '0 18px' }}
              data-testid="tx-editor-message"
            >
              {message}
            </p>
          ) : null}
          {error ? (
            <p className="flow-error" style={{ padding: '0 18px' }}>
              {error}
            </p>
          ) : null}
          <div className="tx-editor-foot">
            <Button className="flow-btn" type="button" onClick={discard}>
              Discard
            </Button>
            <Button
              className="flow-btn primary"
              type="button"
              disabled={!dirty || saving}
              onClick={() => void saveEdits()}
              data-testid="tx-editor-save"
            >
              {saving ? 'Saving…' : 'Save edits'}
            </Button>
          </div>
        </div>
        {activeSpeaker ? (
          <Button
            type="button"
            className="tx-editor-active-chip"
            data-testid="tx-editor-active-speaker"
            onClick={jumpToSpeaker}
          >
            ↓ Speaking now:{' '}
            {activeSpeaker.speaker || speakers[activeSpeaker.passage_id] || 'Speaker'}
          </Button>
        ) : null}
      </div>
      <aside className="tx-editor-log" data-testid="tx-correction-log">
        <div className="tx-editor-log-head">
          Correction log · {activeCorrections.length || corrections.length}
        </div>
        <p className="tx-editor-log-intro">
          Every change the correction pass made. Undo puts the original word back.
        </p>
        {corrections.length ? (
          corrections.map(row => (
            <div
              key={row.id}
              className="tx-editor-log-row"
              data-undone={row.undone ? 'true' : 'false'}
              data-testid={`tx-correction-${row.id}`}
            >
              <div className="tx-editor-log-change">
                {row.kind === 'repeated'
                  ? row.before || 'Repeated line removed'
                  : `“${row.before || ''}” → “${row.after || ''}”`}
              </div>
              <div className="tx-editor-log-meta">
                <span>
                  {correctionKindLabel(row.kind)}
                  {row.clock ? ` · ${row.clock}` : ''}
                  {row.undone ? ' · undone' : ''}
                </span>
                <Button
                  type="button"
                  className="tx-editor-log-undo"
                  disabled={Boolean(row.undone) || qualityBusy}
                  onClick={() => void undoOne(row.id)}
                >
                  Undo
                </Button>
              </div>
            </div>
          ))
        ) : (
          <p className="tx-editor-log-intro">Run AI correction to populate the log.</p>
        )}
      </aside>
    </div>
  );
}
