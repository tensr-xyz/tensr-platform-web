'use client';
import { Button } from '@/components/ui/button';

import { Button } from '@/components/ui/button';
import './interviews-edge-states.css';

export type InterviewEdgeState = {
  kind: string;
  severity?: 'error' | 'warn' | string;
  title: string;
  body: string;
  actions?: string[];
  source_id?: string | null;
  filename?: string;
  silent_after?: string;
  waiting_count?: number;
  language?: string;
  language_label?: string;
};

export type InterviewEdgeStatesPayload = {
  heading?: string;
  edge_states?: InterviewEdgeState[];
};

export function edgeStateIcon(severity?: string): string {
  return severity === 'error' ? '✕' : '!';
}

export function InterviewsEdgeStatesPanel({
  heading = 'When things go wrong',
  edgeStates,
  onAction,
}: {
  heading?: string;
  edgeStates: InterviewEdgeState[];
  onAction?: (action: string, edge: InterviewEdgeState) => void;
}) {
  if (!edgeStates.length) return null;
  return (
    <aside className="ix-edge" data-testid="interviews-edge-states" aria-label={heading}>
      <div className="ix-edge-card">
        <div className="ix-edge-heading">{heading}</div>
        {edgeStates.map((edge, index) => (
          <div
            key={`${edge.kind}-${edge.source_id || edge.language || index}`}
            className="ix-edge-row"
            data-severity={edge.severity === 'error' ? 'error' : 'warn'}
            data-kind={edge.kind}
            data-testid={`edge-state-${edge.kind}`}
          >
            <span className="ix-edge-icon" aria-hidden="true">
              {edgeStateIcon(edge.severity)}
            </span>
            <div className="ix-edge-body">
              <div className="ix-edge-title">{edge.title}</div>
              <div className="ix-edge-copy">{edge.body}</div>
              {(edge.actions || []).length ? (
                <div className="ix-edge-actions">
                  {(edge.actions || []).map(action => (
                    <Button
                      key={action}
                      type="button"
                      className={action === 'Remove' ? 'ix-edge-action muted' : 'ix-edge-action'}
                      onClick={() => onAction?.(action, edge)}
                    >
                      {action}
                    </Button>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        ))}
      </div>
    </aside>
  );
}
