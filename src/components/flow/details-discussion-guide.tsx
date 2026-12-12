'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { flowFetch, flowJson, readableApiError } from '@/lib/flow-api';
import './details-discussion-guide.css';

export type GuideConcept = {
  id?: string;
  name?: string;
  synonyms?: string[];
  description?: string;
};

export type GuideSection = {
  id?: string;
  index?: number;
  title?: string;
  blurb?: string;
  questions?: string[];
  objectives?: string[];
};

export type GuideCoverageRow = {
  index?: number;
  title?: string;
  coverage_label?: string;
  skipped_count?: number;
  covered_count?: number;
  interview_count?: number;
};

export type DiscussionGuidePayload = {
  guide?: {
    filename?: string;
    sections?: GuideSection[];
    concepts?: GuideConcept[];
    objectives?: string[];
  } | null;
  coverage?: GuideCoverageRow[];
  concepts?: GuideConcept[];
};

export function coverageTone(label: string | undefined): 'warn' | 'ok' {
  return String(label || '')
    .toLowerCase()
    .startsWith('skipped')
    ? 'warn'
    : 'ok';
}

export function conceptAlsoLine(concept: GuideConcept): string {
  const syns = (concept.synonyms || []).map(s => String(s).trim()).filter(Boolean);
  if (!syns.length) return '';
  return `Also: ${syns.map(s => `"${s}"`).join(', ')}`;
}

/** Q3 · Details · Discussion guide, objectives & concepts */
export function DetailsDiscussionGuide({ projectId }: { projectId: string }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [payload, setPayload] = useState<DiscussionGuidePayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editingConceptId, setEditingConceptId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftSynonyms, setDraftSynonyms] = useState('');

  const load = () => {
    setError(null);
    void flowJson<DiscussionGuidePayload>(`/api/projects/${projectId}/discussion-guide`)
      .then(page => {
        setPayload(page);
        setError(null);
      })
      .catch(err => {
        setPayload({ guide: null, coverage: [], concepts: [] });
        setError(err instanceof Error ? err.message : 'Could not load the discussion guide');
      });
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  async function onUpload(file: File | null) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const body = new FormData();
      body.append('upload', file);
      const res = await flowFetch(`/api/projects/${projectId}/discussion-guide`, {
        method: 'POST',
        body,
      });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(readableApiError(text, res.statusText, res.status) || 'Upload failed');
      }
      const page = (await res.json()) as DiscussionGuidePayload;
      setPayload(page);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function saveConcept(concept: GuideConcept) {
    const concepts = [...(payload?.guide?.concepts || payload?.concepts || [])];
    const idx = concepts.findIndex(c => c.id === concept.id);
    const next = {
      ...concept,
      name: draftName.trim() || concept.name,
      synonyms: draftSynonyms
        .split(',')
        .map(s => s.trim())
        .filter(Boolean),
    };
    if (idx >= 0) concepts[idx] = next;
    else concepts.push(next);
    setBusy(true);
    try {
      const page = await flowJson<DiscussionGuidePayload>(
        `/api/projects/${projectId}/discussion-guide`,
        {
          method: 'PATCH',
          body: JSON.stringify({ concepts }),
        }
      );
      setPayload(page);
      setEditingConceptId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save concept');
    } finally {
      setBusy(false);
    }
  }

  const guide = payload?.guide;
  const sections = guide?.sections || [];
  const coverage = payload?.coverage || [];
  const concepts = guide?.concepts || payload?.concepts || [];
  const questionCount = sections.reduce((n, s) => n + (s.questions?.length || 0), 0);
  const coverageByIndex = new Map(coverage.map(row => [Number(row.index), row]));

  return (
    <div className="details-guide" data-testid="details-discussion-guide">
      <div className="details-guide-head">
        <div className="flow-muted details-label">
          Discussion guide
          {sections.length
            ? ` · ${sections.length} sections${questionCount ? ` · ${questionCount} questions` : ''}`
            : ''}
        </div>
        <div className="details-guide-actions">
          {guide?.filename ? (
            <span className="details-guide-file">{guide.filename} · Replace</span>
          ) : (
            <span className="flow-muted">No guide yet</span>
          )}
          <Button
            type="button"
            className="flow-btn"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
          >
            {guide?.filename ? 'Replace guide' : 'Upload guide'}
          </Button>
          <Input
            ref={fileRef}
            className="sr-only"
            type="file"
            accept=".docx,.pdf,.txt,.xlsx,.csv,.md,.markdown,text/markdown,text/plain,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
            aria-label="Discussion guide file"
            onChange={event => void onUpload(event.target.files?.[0] || null)}
          />
        </div>
      </div>

      {sections.length ? (
        <div className="details-guide-sections" role="list">
          {sections.map(section => {
            const row = coverageByIndex.get(Number(section.index));
            const label = row?.coverage_label || 'no interviews yet';
            const tone = coverageTone(label);
            return (
              <div
                key={section.id || section.index}
                className="details-guide-section"
                role="listitem"
                data-testid={`guide-section-${section.index}`}
              >
                <span className="details-guide-num">{section.index}</span>
                <span className="details-guide-title">{section.title}</span>
                <span className="details-guide-cov" data-tone={tone}>
                  {label}
                </span>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="flow-muted details-guide-empty">
          Upload a discussion guide (.docx, .pdf, .txt, .xlsx, .csv or .md, up to 25 MB). Tensr
          pulls out sections, questions, objectives and concepts.
        </p>
      )}

      <p className="flow-muted details-guide-note">
        Each interview passage is matched to the section it answers, so the interview grid and chat
        can stay inside one section.
      </p>

      <div className="details-guide-concepts-head">
        <div className="flow-muted details-label">Concepts tested · found in the guide</div>
      </div>
      <div className="details-guide-concepts">
        {concepts.length ? (
          concepts.map(concept => {
            const id = String(concept.id || concept.name);
            const editing = editingConceptId === id;
            return (
              <div key={id} className="details-guide-concept" data-testid="guide-concept">
                {editing ? (
                  <>
                    <Input
                      className="flow-input"
                      value={draftName}
                      onChange={e => setDraftName(e.target.value)}
                      aria-label="Concept name"
                    />
                    <Input
                      className="flow-input"
                      value={draftSynonyms}
                      onChange={e => setDraftSynonyms(e.target.value)}
                      aria-label="Concept synonyms"
                      placeholder="synonym one, synonym two"
                    />
                    <Button
                      type="button"
                      className="flow-btn primary"
                      disabled={busy}
                      onClick={() => void saveConcept(concept)}
                    >
                      Save
                    </Button>
                  </>
                ) : (
                  <>
                    <div className="details-guide-concept-name">{concept.name}</div>
                    {conceptAlsoLine(concept) ? (
                      <div className="flow-muted details-guide-concept-also">
                        {conceptAlsoLine(concept)}
                      </div>
                    ) : null}
                    <Button
                      type="button"
                      className="flow-btn details-guide-concept-edit"
                      onClick={() => {
                        setEditingConceptId(id);
                        setDraftName(concept.name || '');
                        setDraftSynonyms((concept.synonyms || []).join(', '));
                      }}
                    >
                      Edit
                    </Button>
                  </>
                )}
              </div>
            );
          })
        ) : (
          <p className="flow-muted">Concepts appear here once a guide is uploaded.</p>
        )}
      </div>
      {error ? <p className="flow-error">{error}</p> : null}
    </div>
  );
}
