'use client';

import { Button } from '@/components/ui/button';

/** Confirm before switching the project's in-use coding dataset (TEN-303 C8 QA). */
export function UseNewerConfirm({
  newerId,
  onCancel,
  onConfirm,
}: {
  newerId: string;
  onCancel: () => void;
  onConfirm: (datasetId: string) => void;
}) {
  return (
    <div className="flow-banner warn" role="alertdialog" aria-label="Confirm use newer coding">
      <span>
        Switch this project’s in-use dataset to the newer coding version? Tables and Themes will
        follow that file.
      </span>
      <Button className="flow-btn" type="button" onClick={onCancel}>
        Cancel
      </Button>
      <Button className="flow-btn primary" type="button" onClick={() => onConfirm(newerId)}>
        Switch to newer
      </Button>
    </div>
  );
}
