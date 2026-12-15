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

const FALLBACK: QualPromptGroup[] = [
  {
    name: 'Explore',
    prompts: ['What themes come up around switching?', 'Who talks about switching the most?'],
  },
  {
    name: 'Analyze',
    prompts: [
      'How do 18-34 and 35+ differ on switching?',
      'Show similarities and differences on switching.',
    ],
  },
  {
    name: 'Suggest',
    prompts: [
      'What follow-ups would deepen the switching story?',
      'Which segments should we probe next?',
    ],
  },
  {
    name: 'Test',
    prompts: ['Is switching stronger for 18-34 than 35+?', 'Which themes look like outliers?'],
  },
  {
    name: 'Write',
    prompts: [
      'Draft a finding on switching for both age bands.',
      'Write a short comparison headline with counts.',
    ],
  },
  {
    name: 'Verify',
    prompts: [
      'Verify the claim that most people want switching.',
      'Show supporting and contradicting evidence for switching.',
    ],
  },
];

/** TEN-305 C46: Explore / Analyze / Suggest / Test / Write / Verify chips. */
export function QualSuggestedPrompts({ payload, onPick }: Props) {
  const groups = payload?.groups?.length ? payload.groups : FALLBACK;
  const [active, setActive] = useState(groups[0]?.name || 'Explore');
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
