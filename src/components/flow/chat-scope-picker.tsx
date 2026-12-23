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

type InterviewListPayload = {
  themes?: unknown;
  interviews?: unknown;
};

function remember(into: string[], seen: Set<string>, raw: unknown) {
  const label = String(raw ?? '').trim();
  if (!label) return;
  const key = label.toLowerCase();
  if (seen.has(key)) return;
  seen.add(key);
  into.push(label);
}

function sortedLabels(values: string[]): string[] {
  return [...values].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
}

/** Labels already on GET /interviews, used until chat-scope returns available_* . */
export function optionsFromInterviews(page: InterviewListPayload | null): {
  segments: string[];
  concepts: string[];
} {
  const segments: string[] = [];
  const concepts: string[] = [];
  const segmentSeen = new Set<string>();
  const conceptSeen = new Set<string>();
  if (!page) return { segments, concepts };
  const interviews = Array.isArray(page.interviews) ? page.interviews : [];
  for (const raw of interviews) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const itemSegments = item.segments;
    if (itemSegments && typeof itemSegments === 'object' && !Array.isArray(itemSegments)) {
      for (const value of Object.values(itemSegments as Record<string, unknown>)) {
        remember(segments, segmentSeen, value);
      }
    }
    for (const key of ['segment', 'age_band', 'display_segment']) {
      remember(segments, segmentSeen, item[key]);
    }
    const speakers = Array.isArray(item.speakers) ? item.speakers : [];
    for (const speakerRaw of speakers) {
      if (!speakerRaw || typeof speakerRaw !== 'object') continue;
      const speaker = speakerRaw as Record<string, unknown>;
      const role = String(speaker.role || '');
      if (role === 'interviewer' || role === 'translator') continue;
      const speakerSegments = speaker.segments;
      if (
        speakerSegments &&
        typeof speakerSegments === 'object' &&
        !Array.isArray(speakerSegments)
      ) {
        for (const value of Object.values(speakerSegments as Record<string, unknown>)) {
          remember(segments, segmentSeen, value);
        }
      }
      for (const key of ['segment', 'age_band', 'display_segment']) {
        remember(segments, segmentSeen, speaker[key]);
      }
    }
    const codes = Array.isArray(item.codes) ? item.codes : [];
    for (const codeRaw of codes) {
      if (!codeRaw || typeof codeRaw !== 'object') continue;
      const row = codeRaw as Record<string, unknown>;
      const section = String(row.section_label || row.section || '').trim();
      if (section) remember(segments, segmentSeen, section);
      else {
        for (const key of ['section_id', 'guide_section_id', 'question_id']) {
          const id = String(row[key] ?? '').trim();
          if (id) {
            remember(segments, segmentSeen, id);
            break;
          }
        }
      }
      for (const key of ['concepts', 'concept_mentions']) {
        const vals = row[key];
        if (Array.isArray(vals)) {
          for (const value of vals) remember(concepts, conceptSeen, value);
        }
      }
      remember(concepts, conceptSeen, row.code || row.theme);
    }
  }
  if (Array.isArray(page.themes)) {
    for (const theme of page.themes) remember(concepts, conceptSeen, theme);
  }
  return { segments: sortedLabels(segments), concepts: sortedLabels(concepts) };
}

async function getScope(projectId: string): Promise<ChatScopePayload | null> {
  try {
    return await flowJson<ChatScopePayload>(`/api/projects/${projectId}/interviews/chat-scope`);
  } catch {
    return null;
  }
}

async function getInterviewOptions(projectId: string): Promise<{
  segments: string[];
  concepts: string[];
}> {
  try {
    const page = await flowJson<InterviewListPayload>(`/api/projects/${projectId}/interviews`);
    return optionsFromInterviews(page);
  } catch {
    return { segments: [], concepts: [] };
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
    void (async () => {
      const payload = await getScope(projectId);
      if (cancelled) return;
      if (payload?.scope) onChange?.(payload.scope);
      const hasOptions =
        Array.isArray(payload?.available_segments) || Array.isArray(payload?.available_concepts);
      if (hasOptions) {
        setLoadedSegments((payload?.available_segments || []).filter(Boolean));
        setLoadedConcepts((payload?.available_concepts || []).filter(Boolean));
        setOptionsLoaded(true);
        return;
      }
      const fromInterviews = await getInterviewOptions(projectId);
      if (cancelled) return;
      setLoadedSegments(fromInterviews.segments);
      setLoadedConcepts(fromInterviews.concepts);
      setOptionsLoaded(true);
    })().catch(() => {
      /* keep the empty local chip if load fails */
    });
    return () => {
      cancelled = true;
    };
  }, [projectId, onChange]);

  const showSegments = segmentOptions.length > 0;
  const showConcepts = conceptOptions.length > 0;
  if (projectId && optionsLoaded && !showSegments && !showConcepts) return null;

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
          {showSegments ? (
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
          ) : null}
          {showConcepts ? (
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
          ) : null}
          <Button type="button" className="chat-next-step" onClick={apply}>
            Apply to later messages
          </Button>
        </div>
      ) : null}
    </div>
  );
}
