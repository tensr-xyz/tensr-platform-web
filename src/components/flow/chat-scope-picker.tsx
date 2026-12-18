'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ChoiceSelect } from '@/components/ui/select';
import { flowJson } from '@/lib/flow-api';

export type ChatScope = {
  segments?: string[];
  concepts?: string[];
};

async function putScope(projectId: string, scope: ChatScope) {
  return flowJson(`/api/projects/${projectId}/interviews/chat-scope`, {
    method: 'PUT',
    body: JSON.stringify({
      segments: scope.segments || [],
      concepts: scope.concepts || [],
    }),
  });
}

type ChatScopePayload = {
  scope?: ChatScope;
  available_segments?: string[];
  available_concepts?: string[];
};

async function getScope(projectId: string): Promise<ChatScopePayload | null> {
  try {
    return await flowJson<ChatScopePayload>(`/api/projects/${projectId}/interviews/chat-scope`);
  } catch {
    return null;
  }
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
  const [loadedSegments, setLoadedSegments] = useState<string[]>([]);
  const [loadedConcepts, setLoadedConcepts] = useState<string[]>([]);
  const [optionsLoaded, setOptionsLoaded] = useState(false);
  const segmentOptions = optionsLoaded ? loadedSegments : segments;
  const conceptOptions = optionsLoaded ? loadedConcepts : concepts;
  const active = [
    ...(value?.segments || []).map(s => `@${s}`),
    ...(value?.concepts || []).map(c => `#${c}`),
  ];

  useEffect(() => {
    setSegment(value?.segments?.[0] || '');
    setConcept(value?.concepts?.[0] || '');
  }, [value]);

  useEffect(() => {
    if (!projectId) return;
    let cancelled = false;
    void getScope(projectId)
      .then(payload => {
        if (cancelled || !payload) return;
        if (payload.scope) onChange?.(payload.scope);
        const hasOptions =
          Array.isArray(payload.available_segments) || Array.isArray(payload.available_concepts);
        if (hasOptions) {
          setLoadedSegments((payload.available_segments || []).filter(Boolean));
          setLoadedConcepts((payload.available_concepts || []).filter(Boolean));
          setOptionsLoaded(true);
        }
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
                ...segmentOptions.map(s => ({ value: s, label: `@${s}` })),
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
                ...conceptOptions.map(c => ({ value: c, label: `#${c}` })),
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
