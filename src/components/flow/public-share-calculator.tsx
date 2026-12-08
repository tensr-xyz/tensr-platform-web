'use client';

import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import './public-share-calculator.css';

export type PublicShareCalculatorDef = {
  id: string;
  label?: string;
  output_label?: string;
  formula: string;
  inputs: { name: string; label: string; default?: number }[];
};

/** Viewer calculator on a published report (TEN-171 C5). */
export function PublicShareCalculator({
  calculator,
  onEvaluate,
}: {
  calculator: PublicShareCalculatorDef;
  onEvaluate: (values: Record<string, number>) => Promise<{ value: number; output_label?: string }>;
}) {
  const defaults = useMemo(() => {
    const out: Record<string, string> = {};
    for (const input of calculator.inputs || []) {
      out[input.name] = String(input.default ?? 0);
    }
    return out;
  }, [calculator.inputs]);
  const [draft, setDraft] = useState(defaults);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ value: number; label: string } | null>(null);

  const run = () => {
    setBusy(true);
    setError('');
    const values: Record<string, number> = {};
    for (const input of calculator.inputs || []) {
      const raw = draft[input.name];
      const num = Number(raw);
      if (!Number.isFinite(num)) {
        setBusy(false);
        setError(`Enter a number for ${input.label}`);
        return;
      }
      values[input.name] = num;
    }
    void onEvaluate(values)
      .then(res => {
        setResult({
          value: res.value,
          label: res.output_label || calculator.output_label || 'Result',
        });
      })
      .catch(err => setError(err instanceof Error ? err.message : 'Could not calculate that'))
      .finally(() => setBusy(false));
  };

  return (
    <div className="public-share-calculator" aria-label={calculator.label || 'Calculator'}>
      <strong className="public-share-calculator-title">
        {calculator.label || calculator.output_label || 'Calculator'}
      </strong>
      <div className="public-share-calculator-inputs">
        {(calculator.inputs || []).map(input => (
          <label key={input.name} className="public-share-calculator-field">
            <span>{input.label}</span>
            <Input
              type="number"
              inputMode="decimal"
              aria-label={input.label}
              value={draft[input.name] ?? ''}
              onChange={event => setDraft(prev => ({ ...prev, [input.name]: event.target.value }))}
            />
          </label>
        ))}
      </div>
      <div className="public-share-calculator-actions">
        <Button type="button" className="flow-btn" disabled={busy} onClick={run}>
          Calculate
        </Button>
        {result ? (
          <span className="public-share-calculator-result" aria-live="polite">
            {result.label}: {result.value.toLocaleString('en-GB', { maximumFractionDigits: 4 })}
          </span>
        ) : null}
      </div>
      {error ? <p className="public-share-calculator-error">{error}</p> : null}
    </div>
  );
}
