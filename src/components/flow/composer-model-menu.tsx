'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Segmented } from '@/components/ui/segmented';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/atoms/popover';
import { modelButtonLabel, validChoice, type ModelChoices } from '@/lib/model-choice';

/** Paper "TEN-174 · Composer": pick the model and effort for the next messages. */
export function ComposerModelMenu({
  choices,
  model,
  effort,
  onChange,
}: {
  choices: ModelChoices;
  model: string | null;
  effort: string | null;
  onChange: (pick: { model: string | null; effort: string | null }) => void;
}) {
  const [open, setOpen] = useState(false);
  const current = validChoice(choices, { model, effort });
  const activeModel = current.model ?? choices.defaultModel;
  const activeEffort = current.effort ?? choices.defaultEffort;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button className="chat-model-button" type="button" aria-label="Choose model and effort">
          {modelButtonLabel(choices, current)} ▾
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" side="top" className="chat-model-menu">
        {choices.models.length > 1 ? (
          <>
            <strong>Model</strong>
            <div className="chat-model-list" role="radiogroup" aria-label="Model">
              {choices.models.map(item => (
                <Button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={activeModel === item.id}
                  data-active={activeModel === item.id}
                  onClick={() => onChange({ model: item.id, effort: current.effort })}
                >
                  <span>{item.label}</span>
                  {activeModel === item.id ? <span>Selected</span> : null}
                </Button>
              ))}
            </div>
          </>
        ) : null}
        {choices.efforts.length > 1 ? (
          <>
            <strong>Effort</strong>
            <Segmented
              className="mode-switch"
              aria-label="Effort"
              value={activeEffort ?? ''}
              onValueChange={value => onChange({ model: current.model, effort: value })}
              options={choices.efforts.map(item => ({
                value: item.id as string,
                label: item.label,
              }))}
            />
          </>
        ) : null}
        <p>
          Applies to your next messages in this chat. Higher effort takes longer. Only the choices
          your workspace offers are listed.
        </p>
      </PopoverContent>
    </Popover>
  );
}
