'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export type ResponsesColumnPromptField = {
  id: string;
  label: string;
  value?: string;
  placeholder?: string;
};

/** In-page fields for a Responses column action. The browser prompt box is not used. */
export function ResponsesColumnPrompt({
  title,
  fields,
  submitLabel,
  onCancel,
  onSubmit,
}: {
  title: string;
  fields: ResponsesColumnPromptField[];
  submitLabel: string;
  onCancel: () => void;
  onSubmit: (values: Record<string, string>) => void;
}) {
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map(field => [field.id, field.value || '']))
  );

  return (
    <form
      className="responses-column-prompt"
      data-testid="responses-column-prompt"
      onSubmit={event => {
        event.preventDefault();
        onSubmit(values);
      }}
    >
      <p className="responses-column-prompt-title">{title}</p>
      {fields.map(field => (
        <label key={field.id} className="column-menu-label">
          {field.label}
          <Input
            aria-label={field.label}
            value={values[field.id] || ''}
            placeholder={field.placeholder}
            onChange={event =>
              setValues(current => ({ ...current, [field.id]: event.target.value }))
            }
          />
        </label>
      ))}
      <div className="flow-row">
        <Button className="flow-btn primary" type="submit">
          {submitLabel}
        </Button>
        <Button className="flow-btn" type="button" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
