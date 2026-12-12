'use client';

import { Button } from '@/components/ui/button';
import {
  DEFAULT_ALL_LABEL,
  isAllSelection,
  type PublicViewerControl,
} from '@/lib/share-viewer-controls';
import './public-share-group-rail.css';

const ALL_VALUE = '__all__';

/**
 * Groups down the left of a published dashboard. One pick refilters every chart
 * (Paper: TEN-152 · Public viewer · Group switcher on a published report).
 */
export function PublicShareGroupRail({
  control,
  value,
  busy,
  onPick,
}: {
  control: PublicViewerControl;
  value: unknown;
  busy?: boolean;
  onPick: (next: string) => void;
}) {
  const allLabel = control.allLabel || DEFAULT_ALL_LABEL;
  const current = isAllSelection(control, value)
    ? ALL_VALUE
    : String(Array.isArray(value) ? (value[0] ?? '') : (value ?? '')) || ALL_VALUE;

  return (
    <div className="pv-group-rail" aria-label="Groups">
      <p className="pv-group-rail-label">{control.label || 'Groups'}</p>
      <nav className="pv-group-list">
        <Button
          type="button"
          className="pv-group-item"
          data-active={current === ALL_VALUE ? 'true' : 'false'}
          disabled={busy}
          onClick={() => onPick(ALL_VALUE)}
        >
          {allLabel}
        </Button>
        {control.options.map(option => {
          const selected = current === option.value;
          return (
            <Button
              key={option.value}
              type="button"
              className="pv-group-item"
              data-active={selected ? 'true' : 'false'}
              disabled={busy}
              onClick={() => onPick(option.value)}
            >
              {option.label}
            </Button>
          );
        })}
      </nav>
    </div>
  );
}
