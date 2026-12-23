'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import './qual-suggested-prompts.css';

export type QualPromptGroup = {
  name: string;
  prompts: string[];
};

export type QualSuggestedPromptsPayload = {
  groups?: QualPromptGroup[];
};

type Props = {
  payload?: QualSuggestedPromptsPayload | null;
  onPick?: (prompt: string) => void;
};

/** TEN-305 C46: Explore / Analyze / Suggest / Test / Write / Verify chips. */
export function QualSuggestedPrompts({ payload, onPick }: Props) {
  const groups = payload?.groups?.length ? payload.groups : [];
  const [active, setActive] = useState(groups[0]?.name || 'Explore');
  if (!groups.length) return null;
  const current = groups.find(g => g.name === active) || groups[0];

  return (
    <div className="qual-suggested-prompts" data-testid="qual-suggested-prompts">
      <div className="qual-suggested-prompts-tabs" role="tablist" aria-label="Suggested prompts">
        {groups.map(group => (
          <Button
            key={group.name}
            type="button"
            role="tab"
            variant="outline"
            size="compact"
            aria-selected={group.name === active}
            className={
              group.name === active
                ? 'qual-suggested-prompts-tab active'
                : 'qual-suggested-prompts-tab'
            }
            onClick={() => setActive(group.name)}
          >
            {group.name}
          </Button>
        ))}
      </div>
      <div className="qual-suggested-prompts-list" role="tabpanel">
        {(current?.prompts || []).map(prompt => (
          <Button
            key={prompt}
            type="button"
            variant="outline"
            size="compact"
            className="qual-suggested-prompts-chip"
            onClick={() => onPick?.(prompt)}
          >
            {prompt}
          </Button>
        ))}
      </div>
    </div>
  );
}
