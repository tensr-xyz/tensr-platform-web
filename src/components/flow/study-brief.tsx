'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { flowJson } from '@/lib/flow-api';
import { projectSectionPath } from '@/components/flow/project-tabs';

type Brief = {
  audience?: string;
  question?: string;
  weight?: string;
};

function briefSummaryLine(brief: Brief | null | undefined): string {
  const audience = String(brief?.audience || '').trim();
  const question = String(brief?.question || '').trim();
  if (audience && question) return `${audience} · ${question}`;
  return audience || question;
}

/** Editable study brief on Details (Paper 2d / 2f). Used by decks, leads, report. */
export function StudyBrief({ projectId }: { projectId: string }) {
  const [audience, setAudience] = useState('');
  const [question, setQuestion] = useState('');
  const [weight, setWeight] = useState('');
  const [status, setStatus] = useState('');
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const dirtyRef = useRef(false);

  useEffect(() => {
    let live = true;
    dirtyRef.current = false;
    void flowJson<{ brief?: Brief | null }>(`/api/projects/${projectId}/study-brief`)
      .then(body => {
        if (!live || dirtyRef.current) return;
        const brief = body.brief;
        setAudience(brief?.audience || '');
        setQuestion(brief?.question || '');
        setWeight(brief?.weight || '');
        setLoaded(true);
      })
      .catch(() => {
        if (!live) return;
        setFailed(true);
        setStatus('Could not load the brief.');
      });
    return () => {
      live = false;
    };
  }, [projectId]);

  function edit(setter: (value: string) => void, value: string) {
    dirtyRef.current = true;
    setter(value);
  }

  async function save() {
    if (!loaded || saving) return;
    setSaving(true);
    setFailed(false);
    setStatus('Saving…');
    try {
      await flowJson(`/api/projects/${projectId}/study-brief`, {
        method: 'PUT',
        body: JSON.stringify({ audience, question, weight }),
      });
      dirtyRef.current = false;
      setStatus('Saved');
    } catch {
      setFailed(true);
      setStatus('Could not save the brief.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="study-brief-panel" aria-label="Study brief">
      <div className="study-brief-head">
        <div>
          <h3>Study brief</h3>
          <p className="flow-muted">Who was surveyed, targets, goals and weight — saved once.</p>
        </div>
        <span className="study-brief-used-by">Used by: decks, leads, report</span>
      </div>
      <label className="flow-field">
        Who was surveyed, and are there targets?
        <Textarea
          value={audience}
          onChange={event => edit(setAudience, event.target.value)}
          rows={2}
        />
      </label>
      <label className="flow-field">
        What should the study answer?
        <Textarea
          value={question}
          onChange={event => edit(setQuestion, event.target.value)}
          rows={2}
        />
      </label>
      <div className="study-brief-weight-row">
        <label className="flow-field">
          Weight
          <Input value={weight} onChange={event => edit(setWeight, event.target.value)} />
        </label>
        <Button
          className="flow-btn primary"
          type="button"
          disabled={!loaded || saving}
          onClick={() => void save()}
        >
          Save brief
        </Button>
      </div>
      {status ? (
        <p className={failed ? 'flow-error' : 'flow-muted'} role={failed ? 'alert' : 'status'}>
          {status}
        </p>
      ) : null}
    </section>
  );
}

/** One-line read-only summary on Report › Overview (Paper 6a). */
export function StudyBriefSummary({ projectId }: { projectId: string }) {
  const [line, setLine] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void flowJson<{ brief?: Brief | null }>(`/api/projects/${projectId}/study-brief`)
      .then(body => {
        if (!live) return;
        const summary = briefSummaryLine(body.brief);
        setLine(summary || '');
      })
      .catch(() => {
        if (!live) return;
        setLine('');
      });
    return () => {
      live = false;
    };
  }, [projectId]);

  if (line === null) return null;

  return (
    <p className="study-brief-summary" aria-label="Study brief summary">
      <span className="study-brief-summary-label">Brief:</span>
      <span className="study-brief-summary-text">
        {line || 'Not set yet — decks and leads will ask once if empty.'}
      </span>
      <Link className="study-brief-summary-edit" href={projectSectionPath(projectId, 'details')}>
        Edit in Details
      </Link>
    </p>
  );
}

export { briefSummaryLine };
