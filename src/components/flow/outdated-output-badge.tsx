'use client';

import { Button } from '@/components/ui/button';
import './outdated-output-badge.css';

/** Paper TEN-150 · Outdated badge with Update on an output that has not re-run. */
export function OutdatedOutputBadge({
  onUpdate,
  updateLabel = 'Update',
  disabled = false,
  note,
}: {
  onUpdate?: () => void;
  updateLabel?: string;
  disabled?: boolean;
  note?: string;
}) {
  return (
    <div className="outdated-output-badge" data-testid="outdated-output-badge">
      <span className="outdated-output-pill">Outdated</span>
      {onUpdate ? (
        <Button
          type="button"
          className="outdated-output-update"
          disabled={disabled}
          onClick={onUpdate}
        >
          {updateLabel}
        </Button>
      ) : null}
      {note ? <p className="outdated-output-note">{note}</p> : null}
    </div>
  );
}
