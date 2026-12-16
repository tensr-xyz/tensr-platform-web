'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ChoiceSelect } from '@/components/ui/select';

export type ChatScope = {
  segments?: string[];
  concepts?: string[];
};

async function putScope(projectId: string, scope: ChatScope) {
  const res = await fetch(`/api/projects/${projectId}/interviews/chat-scope`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      segments: scope.segments || [],
      concepts: scope.concepts || [],
    }),
  });
  if (!res.ok) throw new Error('scope save failed');
  return res.json();
}

async function getScope(projectId: string): Promise<ChatScope | null> {
  const res = await fetch(`/api/projects/${projectId}/interviews/chat-scope`);
  if (!res.ok) return null;
  const data = (await res.json()) as { scope?: ChatScope };
  return data.scope || null;
}

/** TEN-305 C83 / Paper K2: + Filters and # concept picker for persistent chat scope. */
export function ChatScopePicker({
  projectId,
  segments = [],
  concepts = [],
  value,
  onChange,
}: {
  projectId?: string;
  segments?: string[];
  concepts?: string[];
  value?: ChatScope | null;
  onChange?: (scope: ChatScope) => void;
}) {
  const [open, setOpen] = useState(false);
  const [segment, setSegment] = useState(value?.segments?.[0] || '');
  const [concept, setConcept] = useState(value?.concepts?.[0] || '');
  const active = [
    ...(value?.segments || []).map(s => `@${s}`),
    ...(value?.concepts || []).map(c => `#${c}`),
  ];

  useEffect(() => {
    setSegment(value?.segments?.[0] || '');
    setConcept(value?.concepts?.[0] || '');
  }, [value]);

  useEffect(() => {
    if (!projectId || !onChange) return;
    let cancelled = false;
    void getScope(projectId)
      .then(scope => {
        if (!cancelled && scope) onChange(scope);
      })
      .catch(() => {
        /* keep the empty local chip if load fails */
      });
    return () => {
      cancelled = true;
    };
  }, [projectId, onChange]);

  const apply = async () => {
    const next: ChatScope = {
      segments: segment ? [segment] : [],
      concepts: concept ? [concept] : [],
    };
    onChange?.(next);
    if (projectId) {
      try {
        await putScope(projectId, next);
      } catch {
        /* keep local chip even if save fails */
      }
    }
    setOpen(false);
  };

  return (
    <div className="chat-scope-picker" data-testid="chat-scope-picker">
      <Button
        type="button"
        className="chat-next-step"
        data-testid="chat-scope-filters"
        onClick={() => setOpen(v => !v)}
      >
        + Filters
      </Button>
      {active.length ? (
        <span className="chat-scope-chip" data-testid="chat-scope-chip">
          {active.join(' · ')}
        </span>
      ) : null}
      {open ? (
        <div className="chat-scope-panel" data-testid="chat-scope-panel">
          <label className="chat-scope-field">
            Segment
            <ChoiceSelect
              aria-label="Segment filter"
              value={segment}
              placeholder="Any"
              onValueChange={setSegment}
              options={[
                { value: '', label: 'Any' },
                ...segments.map(s => ({ value: s, label: `@${s}` })),
              ]}
            />
          </label>
          <label className="chat-scope-field">
            # Concept
            <ChoiceSelect
              aria-label="Concept filter"
              value={concept}
              placeholder="Any"
              onValueChange={setConcept}
              options={[
                { value: '', label: 'Any' },
                ...concepts.map(c => ({ value: c, label: `#${c}` })),
              ]}
            />
          </label>
          <Button type="button" className="chat-next-step" onClick={apply}>
            Apply to later messages
          </Button>
        </div>
      ) : null}
    </div>
  );
}
