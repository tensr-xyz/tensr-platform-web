'use client';

import { Button } from '@/components/ui/button';
import { encodingOptionsFor, labelForEncoding, type TextEncodingOption } from '@/lib/text-encoding';
import './text-encoding-picker.css';

/** Encoding choice under Add data when a text file is not UTF-8 (Paper TEN-160 · text encoding). */
export function TextEncodingPicker({
  fileName,
  detected,
  value,
  onChange,
  onConfirm,
  onCancel,
  busy,
}: {
  fileName: string;
  detected: string;
  value: string;
  onChange: (encoding: string) => void;
  onConfirm: () => void;
  onCancel: () => void;
  busy?: boolean;
}) {
  const options: TextEncodingOption[] = encodingOptionsFor(detected);

  return (
    <div className="text-encoding-picker" role="group" aria-label="Text encoding">
      <strong>Text encoding · this file is not UTF-8</strong>
      <span className="flow-muted">
        {fileName} looks like {labelForEncoding(detected)}. Pick the encoding so accents and curly
        quotes stay readable.
      </span>
      <div className="text-encoding-options" role="listbox" aria-label="Encoding">
        {options.map(option => (
          <Button
            key={option.id}
            type="button"
            role="option"
            aria-selected={value === option.id}
            className="text-encoding-option"
            data-active={value === option.id}
            disabled={busy}
            onClick={() => onChange(option.id)}
          >
            <strong>{option.label}</strong>
            <span className="flow-muted">{option.hint}</span>
          </Button>
        ))}
      </div>
      <div className="flow-row text-encoding-actions">
        <Button className="flow-btn" type="button" disabled={busy} onClick={onCancel}>
          Cancel
        </Button>
        <Button className="flow-btn primary" type="button" disabled={busy} onClick={onConfirm}>
          {busy ? 'Uploading…' : 'Upload with this encoding'}
        </Button>
      </div>
    </div>
  );
}
