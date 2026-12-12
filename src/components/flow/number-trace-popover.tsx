'use client';

import { Button } from '@/components/ui/button';
import type { NumberTrace } from '@/lib/number-trace';

/** Paper 9f · number trace: where a table figure came from. */
export function NumberTracePopover({
  trace,
  onShowRespondents,
  onComment,
}: {
  trace: NumberTrace;
  onShowRespondents?: () => void;
  onComment?: () => void;
}) {
  // Never paint placeholder "None" lines on a public drill (TEN-171 C1).
  const rows = trace.rows.filter(row => {
    const value = String(row.value || '').trim();
    return value.length > 0 && value.toLowerCase() !== 'none';
  });
  return (
    <div className="number-trace" aria-label="Number trace">
      <div className="number-trace-head">
        <span className="number-trace-value">{trace.value}</span>
        <span className="number-trace-context">{trace.context}</span>
      </div>
      <div className="number-trace-rows">
        {rows.map(row => (
          <div key={row.label} className="number-trace-row">
            <span className="number-trace-label">{row.label}</span>
            <span
              className={
                row.accent ? 'number-trace-detail number-trace-accent' : 'number-trace-detail'
              }
            >
              {row.value}
            </span>
          </div>
        ))}
      </div>
      {trace.breakdown?.length ? (
        <div className="number-trace-breakdown" aria-label="Column breakdown">
          <strong className="number-trace-breakdown-title">
            {trace.breakdownTitle || 'Column'}
          </strong>
          <table className="number-trace-breakdown-table">
            <thead>
              <tr>
                <th scope="col">Answer</th>
                <th scope="col">%</th>
                <th scope="col">n</th>
              </tr>
            </thead>
            <tbody>
              {trace.breakdown.map(row => (
                <tr key={row.label}>
                  <th scope="row">{row.label}</th>
                  <td>{row.percent}</td>
                  <td>{row.n}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      <div className="number-trace-actions">
        {onShowRespondents ? (
          <Button className="flow-btn" type="button" onClick={onShowRespondents}>
            {trace.showRespondentsLabel}
          </Button>
        ) : null}
        {onComment ? (
          <Button className="flow-btn" type="button" onClick={onComment}>
            Comment
          </Button>
        ) : null}
      </div>
    </div>
  );
}
