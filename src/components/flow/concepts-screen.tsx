'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ChoiceSelect } from '@/components/ui/select';
import { flowJson } from '@/lib/flow-api';
import './concepts-screen.css';

export type QualConcept = {
  id: string;
  label: string;
  definition?: string;
  synonyms?: string[];
  letter?: string;
};

export type ConceptCard = {
  id: string;
  letter?: string;
  label: string;
  title?: string;
  blurb?: string;
  badge?: string;
  needs_check?: boolean;
  sentiment_bar?: {
    positive?: number;
    neutral?: number;
    negative?: number;
    unknown?: number;
  };
  sentiment_label?: string;
};

export type TimelineBand = {
  mention_id?: string;
  concept_id?: string;
  letter?: string;
  start_pct?: number;
  width_pct?: number;
  passage_id?: string;
  text?: string;
};

export type TimelineRow = {
  concept_id: string;
  letter?: string;
  label?: string;
  bands?: TimelineBand[];
};

export type ConceptTimeline = {
  title?: string;
  hint?: string;
  legend?: string;
  letter_order?: string[];
  rows?: TimelineRow[];
  interview_id?: string;
  label?: string;
};

export type ConceptsAnalysis = {
  concepts?: QualConcept[];
  cards?: ConceptCard[];
  empty_files?: { id?: string; filename?: string; label?: string }[];
  empty_label?: string;
  mentions?: { id?: string; concept_id?: string; interview_id?: string; text?: string }[];
};

export function conceptSynonymLine(concept: QualConcept): string {
  const synonyms = (concept.synonyms || []).filter(Boolean);
  if (!synonyms.length) return concept.definition || '';
  const also = synonyms
    .slice(0, 3)
    .map(s => `“${s}”`)
    .join(', ');
  return `${concept.definition || concept.label} · also ${also}`;
}

export function ConceptsScreen({
  projectId,
  guideText = '',
  interviews = [],
  canEdit = true,
}: {
  projectId: string;
  guideText?: string;
  interviews?: { id: string; filename?: string; display_label?: string; pseudonym?: string }[];
  canEdit?: boolean;
}) {
  const [concepts, setConcepts] = useState<QualConcept[]>([]);
  const [cards, setCards] = useState<ConceptCard[]>([]);
  const [emptyLabel, setEmptyLabel] = useState('');
  const [emptyFiles, setEmptyFiles] = useState<
    { id?: string; filename?: string; label?: string }[]
  >([]);
  const [timeline, setTimeline] = useState<ConceptTimeline | null>(null);
  const [timelineInterviewId, setTimelineInterviewId] = useState('');
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [editorOpen, setEditorOpen] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [selectedBand, setSelectedBand] = useState<TimelineBand | null>(null);
  const [mentionedInterviewIds, setMentionedInterviewIds] = useState<string[]>([]);

  const interviewOptions = useMemo(
    () =>
      interviews.map(row => ({
        value: row.id,
        label:
          row.display_label || row.pseudonym || (row.filename || row.id).replace(/\.[^.]+$/, ''),
      })),
    [interviews]
  );

  const loadAnalysis = useCallback(async () => {
    const page = await flowJson<ConceptsAnalysis>(`/api/projects/${projectId}/concepts/analysis`);
    if (page.concepts?.length) setConcepts(page.concepts);
    setCards(page.cards || []);
    setEmptyLabel(page.empty_label || '');
    setEmptyFiles(page.empty_files || []);
    const mentioned = [
      ...new Set(
        (page.mentions || []).map(row => String(row.interview_id || '').trim()).filter(Boolean)
      ),
    ];
    setMentionedInterviewIds(mentioned);
  }, [projectId]);

  const loadTimeline = useCallback(
    async (interviewId: string) => {
      if (!interviewId) {
        setTimeline(null);
        return;
      }
      const page = await flowJson<{ timeline?: ConceptTimeline } & ConceptTimeline>(
        `/api/projects/${projectId}/concepts/timeline/${interviewId}`
      );
      setTimeline(page.timeline || page);
    },
    [projectId]
  );

  useEffect(() => {
    let live = true;
    void flowJson<{ concepts?: QualConcept[] }>(`/api/projects/${projectId}/concepts`)
      .then(page => {
        if (!live) return;
        setConcepts(page.concepts || []);
      })
      .catch(err => {
        if (!live) return;
        setError(err instanceof Error ? err.message : 'Could not load concepts');
      });
    void loadAnalysis().catch(() => undefined);
    return () => {
      live = false;
    };
  }, [projectId, loadAnalysis]);

  useEffect(() => {
    const preferred =
      mentionedInterviewIds.find(id => interviews.some(row => row.id === id)) ||
      interviews[0]?.id ||
      '';
    if (!preferred) return;
    if (!timelineInterviewId) {
      setTimelineInterviewId(preferred);
      return;
    }
    if (
      mentionedInterviewIds.length &&
      !mentionedInterviewIds.includes(timelineInterviewId) &&
      preferred !== timelineInterviewId
    ) {
      setTimelineInterviewId(preferred);
    }
  }, [interviews, timelineInterviewId, mentionedInterviewIds]);

  useEffect(() => {
    if (!timelineInterviewId) return;
    void loadTimeline(timelineInterviewId).catch(() => setTimeline(null));
  }, [timelineInterviewId, loadTimeline]);

  const saveConcepts = async (next: QualConcept[]) => {
    const page = await flowJson<{ concepts?: QualConcept[] }>(
      `/api/projects/${projectId}/concepts`,
      {
        method: 'PUT',
        body: JSON.stringify({ concepts: next }),
      }
    );
    setConcepts(page.concepts || next);
  };

  const runAnalysis = async () => {
    setBusy(true);
    setError('');
    try {
      const page = await flowJson<ConceptsAnalysis>(`/api/projects/${projectId}/concepts/run`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setConcepts(page.concepts || concepts);
      setCards(page.cards || []);
      setEmptyLabel(page.empty_label || '');
      setEmptyFiles(page.empty_files || []);
      const mentioned = [
        ...new Set(
          (page.mentions || []).map(row => String(row.interview_id || '').trim()).filter(Boolean)
        ),
      ];
      setMentionedInterviewIds(mentioned);
      const timelineId =
        timelineInterviewId && mentioned.includes(timelineInterviewId)
          ? timelineInterviewId
          : mentioned.find(id => interviews.some(row => row.id === id)) || timelineInterviewId;
      if (timelineId && timelineId !== timelineInterviewId) setTimelineInterviewId(timelineId);
      if (timelineId) await loadTimeline(timelineId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not run concept analysis');
    } finally {
      setBusy(false);
    }
  };

  const suggestFromGuide = async () => {
    setBusy(true);
    setError('');
    try {
      const page = await flowJson<{ concepts?: QualConcept[] }>(
        `/api/projects/${projectId}/concepts/suggest`,
        {
          method: 'POST',
          body: JSON.stringify({ guide_text: guideText }),
        }
      );
      const suggested = page.concepts || [];
      if (!suggested.length) {
        setError('No concepts found in the discussion guide yet.');
        return;
      }
      await saveConcepts(suggested);
      setEditorOpen(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not suggest concepts');
    } finally {
      setBusy(false);
    }
  };

  const copyConcepts = async () => {
    const page = await flowJson<{ payload?: unknown }>(
      `/api/projects/${projectId}/concepts/export`,
      {
        method: 'POST',
        body: JSON.stringify({}),
      }
    );
    const text = JSON.stringify(page.payload || { concepts }, null, 2);
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
    }
    setPasteText(text);
    setPasteOpen(true);
  };

  const pasteConcepts = async () => {
    setBusy(true);
    setError('');
    try {
      let payload: unknown = pasteText;
      try {
        payload = JSON.parse(pasteText);
      } catch {
        payload = pasteText;
      }
      const page = await flowJson<{ concepts?: QualConcept[] }>(
        `/api/projects/${projectId}/concepts/paste`,
        {
          method: 'POST',
          body: JSON.stringify({ payload }),
        }
      );
      setConcepts(page.concepts || []);
      setPasteOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not paste concepts');
    } finally {
      setBusy(false);
    }
  };

  const dismissEmpty = async () => {
    await flowJson(`/api/projects/${projectId}/concepts/dismiss-empty`, {
      method: 'POST',
      body: JSON.stringify({
        filenames: emptyFiles.map(row => row.filename || row.label || '').filter(Boolean),
        interview_ids: emptyFiles.map(row => row.id || '').filter(Boolean),
      }),
    });
    setEmptyLabel('');
    setEmptyFiles([]);
  };

  const updateDraft = (index: number, patch: Partial<QualConcept>) => {
    setConcepts(current => current.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  };

  const addBlankConcept = () => {
    const letter = String.fromCharCode(65 + concepts.length);
    setConcepts(current => [
      ...current,
      {
        id: `draft-${current.length + 1}`,
        label: '',
        definition: '',
        synonyms: [],
        letter,
      },
    ]);
    setEditorOpen(true);
  };

  return (
    <section className="concepts-screen" data-testid="concepts-screen">
      <div className="concepts-screen-head">
        <div>
          <div className="concepts-screen-kicker">
            Tagged from names and synonyms in transcripts · tag, untag or fix by hand
          </div>
          <h1 className="concepts-screen-title">Concepts</h1>
        </div>
        {canEdit ? (
          <div className="concepts-screen-actions">
            <Button type="button" variant="outline" onClick={() => void copyConcepts()}>
              Copy · Paste concepts
            </Button>
            <Button type="button" onClick={() => void runAnalysis()} disabled={busy}>
              Run concept analysis
            </Button>
          </div>
        ) : null}
      </div>

      {error ? <p className="concepts-muted">{error}</p> : null}

      {cards.length ? (
        <div className="concepts-cards" data-testid="concepts-cards">
          {cards.map(card => (
            <article key={card.id} className="concepts-card">
              <div className="concepts-card-badge" data-warn={card.needs_check ? 'true' : 'false'}>
                {card.badge}
              </div>
              <div className="concepts-card-name">
                {card.title || `${card.letter} · ${card.label}`}
              </div>
              <div className="concepts-card-blurb">{card.blurb}</div>
              <div className="concepts-sentiment-bar" aria-hidden>
                {(['positive', 'neutral', 'negative', 'unknown'] as const).map(tone => {
                  const width = Number(card.sentiment_bar?.[tone] || 0);
                  if (width <= 0) return null;
                  return <span key={tone} data-tone={tone} style={{ width: `${width}%` }} />;
                })}
              </div>
              <div className="concepts-card-sentiment">{card.sentiment_label}</div>
            </article>
          ))}
        </div>
      ) : (
        <p className="concepts-muted" data-testid="concepts-empty">
          Add concepts, then run concept analysis to tag mentions in transcripts.
        </p>
      )}

      <div className="concepts-timeline" data-testid="concepts-timeline">
        <div className="concepts-timeline-head">
          <div className="concepts-timeline-title">{timeline?.title || 'Concept timeline'}</div>
          <div className="concepts-timeline-hint">
            {timeline?.hint || 'Click a band to jump to that point · drag edges to fix'}
          </div>
        </div>
        {interviewOptions.length ? (
          <ChoiceSelect
            aria-label="Timeline interview"
            value={timelineInterviewId}
            onValueChange={setTimelineInterviewId}
            options={interviewOptions}
          />
        ) : null}
        {(timeline?.rows || []).map(row => (
          <div className="concepts-timeline-row" key={row.concept_id}>
            <div className="concepts-timeline-letter">{row.letter}</div>
            <div className="concepts-timeline-track">
              {(row.bands || []).map(band => (
                <Button
                  key={band.mention_id || `${band.concept_id}-${band.start_pct}`}
                  type="button"
                  className="concepts-timeline-band"
                  title={band.text || row.label}
                  style={{
                    left: `${band.start_pct || 0}%`,
                    width: `${band.width_pct || 4}%`,
                  }}
                  onClick={() => setSelectedBand(band)}
                />
              ))}
            </div>
          </div>
        ))}
        <div className="concepts-timeline-legend">
          {timeline?.legend || 'Dark = discussed · pale = referred back to later'}
          {selectedBand?.text ? ` · Selected “${selectedBand.text}”` : ''}
        </div>
      </div>

      {emptyLabel ? (
        <div className="concepts-empty-banner" data-testid="concepts-empty-banner">
          <p>{emptyLabel}</p>
          {canEdit ? (
            <div className="concepts-empty-actions">
              <Button type="button" variant="ghost" onClick={() => setEditorOpen(true)}>
                Add synonyms
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => void runAnalysis()}
                disabled={busy}
              >
                Retry
              </Button>
              <Button type="button" variant="ghost" onClick={() => void dismissEmpty()}>
                Dismiss
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}

      {canEdit ? (
        <div className="concepts-screen-actions">
          <Button type="button" variant="outline" onClick={() => setEditorOpen(open => !open)}>
            {editorOpen ? 'Hide concept list' : 'Edit concepts'}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => void suggestFromGuide()}
            disabled={busy}
          >
            Suggest from guide
          </Button>
          <Button type="button" variant="outline" onClick={addBlankConcept}>
            Add concept
          </Button>
        </div>
      ) : null}

      {editorOpen ? (
        <div className="concepts-editor" data-testid="concepts-editor">
          {concepts.map((row, index) => (
            <div className="concepts-editor-row" key={row.id || index}>
              <label htmlFor={`concept-name-${index}`}>
                Name
                <Input
                  id={`concept-name-${index}`}
                  value={row.label}
                  onChange={event => updateDraft(index, { label: event.target.value })}
                  aria-label={`Concept ${index + 1} name`}
                />
              </label>
              <label htmlFor={`concept-definition-${index}`}>
                Definition
                <Input
                  id={`concept-definition-${index}`}
                  value={row.definition || ''}
                  onChange={event => updateDraft(index, { definition: event.target.value })}
                  aria-label={`Concept ${index + 1} definition`}
                />
              </label>
              <label htmlFor={`concept-synonyms-${index}`}>
                Synonyms
                <Input
                  id={`concept-synonyms-${index}`}
                  value={(row.synonyms || []).join(', ')}
                  onChange={event =>
                    updateDraft(index, {
                      synonyms: event.target.value
                        .split(',')
                        .map(part => part.trim())
                        .filter(Boolean),
                    })
                  }
                  aria-label={`Concept ${index + 1} synonyms`}
                />
              </label>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setConcepts(current => current.filter((_, i) => i !== index))}
              >
                Remove
              </Button>
            </div>
          ))}
          <Button
            type="button"
            onClick={() =>
              void saveConcepts(concepts)
                .then(() => setEditorOpen(false))
                .catch(err => {
                  setError(err instanceof Error ? err.message : 'Could not save concepts');
                })
            }
            disabled={busy}
          >
            Save concepts
          </Button>
        </div>
      ) : null}

      {pasteOpen ? (
        <div className="concepts-paste" data-testid="concepts-paste">
          <p className="concepts-muted">
            Copy this into another project, or paste a concepts list below and save.
          </p>
          <Input
            value={pasteText}
            onChange={event => setPasteText(event.target.value)}
            aria-label="Concepts paste"
          />
          <div className="concepts-screen-actions">
            <Button type="button" onClick={() => void pasteConcepts()} disabled={busy}>
              Paste into this project
            </Button>
            <Button type="button" variant="ghost" onClick={() => setPasteOpen(false)}>
              Close
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
