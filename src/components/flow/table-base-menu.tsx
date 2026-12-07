'use client';

import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/rest';
import {
  TABLE_BASE_POPULATION_OPTIONS,
  tableBaseToolbarLabel,
  type TableBasePopulation,
} from '@/lib/table-base-population';
import './table-base-menu.css';

function formatN(value: number | null | undefined): string | null {
  if (value == null || !Number.isFinite(value)) return null;
  return `n ${Math.round(value).toLocaleString('en-GB')}`;
}

/** Tables toolbar Base menu: answered / asked / all (Paper TEN-163 · Tables · Base menu). */
export function TableBaseMenu({
  value,
  onChange,
  currentN,
  open,
  onOpenChange,
}: {
  value: TableBasePopulation;
  onChange: (next: TableBasePopulation) => void;
  /** Unweighted n for the currently selected population after the last run. */
  currentN?: number | null;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button
          className="flow-btn"
          type="button"
          data-active={open || value !== 'answered'}
          aria-expanded={open}
          aria-label="Base"
        >
          {tableBaseToolbarLabel(value)}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="tables-base-menu">
        <div className="tables-base-menu-head">
          <p className="tables-base-menu-title">Base</p>
          <p className="tables-base-menu-lead">Who is in the percentage base on this table</p>
        </div>
        <div className="tables-base-menu-options" role="listbox" aria-label="Base">
          {TABLE_BASE_POPULATION_OPTIONS.map(option => {
            const active = option.value === value;
            return (
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={active}
                className="tables-base-option"
                data-active={active}
                onClick={() => {
                  onChange(option.value);
                  onOpenChange?.(false);
                }}
              >
                <span className="tables-base-option-row">
                  <span className="tables-base-option-label">{option.label}</span>
                  {active && currentN != null ? (
                    <span className="tables-base-option-n">{formatN(currentN)}</span>
                  ) : null}
                </span>
                <span className="tables-base-option-hint">{option.hint}</span>
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
