'use client';

import { Button } from '@/components/ui/button';
import './public-share-small-base.css';

/** Empty chart/table state when a viewer filter leaves too few people (TEN-171 C8). */
export function PublicShareSmallBase({
  title,
  reason,
  onWiden,
}: {
  title: string;
  reason: string;
  onWiden?: () => void;
}) {
  return (
    <div className="public-share-small-base" role="status" aria-label={title}>
      <div className="public-share-small-base-body">
        <span className="public-share-small-base-icon" aria-hidden />
        <strong className="public-share-small-base-title">
          {reason || 'Not enough people in this group'}
        </strong>
        <p className="public-share-small-base-copy">
          {title ? `${title} is hidden for this filter.` : null} We show figures from 30 people up,
          so they aren&apos;t misleading.
        </p>
        {onWiden ? (
          <Button type="button" className="public-share-small-base-widen" onClick={onWiden}>
            Widen the filter →
          </Button>
        ) : null}
      </div>
    </div>
  );
}
