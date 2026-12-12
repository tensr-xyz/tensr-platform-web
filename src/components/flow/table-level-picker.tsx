'use client';

import { Button } from '@/components/ui/button';
import { confirmedLoopLevels, tableLevelCaption, type ConfirmedLoop } from './table-level-logic';
import './table-level-picker.css';

/**
 * Level row on Tables / Responses for a confirmed loop (Paper
 * "TEN-257 · Tables · Loop level" / "TEN-257 · Responses · Loop level").
 */
export function TableLevelPicker({
  loops,
  respondentCount,
  level,
  onChange,
  className,
}: {
  loops: ConfirmedLoop[] | null | undefined;
  respondentCount?: number | null;
  level: string | null | undefined;
  onChange: (next: string) => void;
  className?: string;
}) {
  const options = confirmedLoopLevels(loops, respondentCount);
  if (!options.length) return null;
  const active = String(level || 'respondent').trim() || 'respondent';

  return (
    <div className={className || 'tables-line'} role="group" aria-label="Data level">
      <span>Level</span>
      {options.map(option => (
        <Button
          key={option.id}
          type="button"
          className={`tables-chip${option.id === active ? ' accent' : ''}`}
          aria-pressed={option.id === active}
          onClick={() => onChange(option.id)}
        >
          {option.label}
        </Button>
      ))}
      <span className="flow-muted">{tableLevelCaption(options, active)}</span>
    </div>
  );
}
