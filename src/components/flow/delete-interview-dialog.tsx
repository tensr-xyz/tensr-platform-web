'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { flowJson } from '@/lib/flow-api';
import './delete-interview-dialog.css';

export type DeleteInterviewImpact = {
  label: string;
  effect: string;
  tone?: string;
};

export type DeleteInterviewPreview = {
  interview_id?: string;
  label?: string;
  title?: string;
  confirm_token?: string;
  remaining_count?: number;
  impact?: DeleteInterviewImpact[];
  warning?: string;
};

export type DeleteInterviewResult = {
  ok?: boolean;
  deleted_id?: string;
  y?: number;
  interview_count?: number;
  label?: string;
};

/** I13 · Delete interview dialog (TEN-306 C22). */
export function DeleteInterviewDialog({
  open,
  onOpenChange,
  projectId,
  interviewId,
  onDeleted,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId?: string;
  interviewId: string;
  onDeleted?: (result: DeleteInterviewResult) => void;
}) {
  const [preview, setPreview] = useState<DeleteInterviewPreview | null>(null);
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open || !projectId || !interviewId) return;
    let live = true;
    setBusy(true);
    setError('');
    setConfirm('');
    setPreview(null);
    void flowJson<DeleteInterviewPreview>(
      `/api/projects/${projectId}/interviews/${interviewId}/delete-preview`
    )
      .then(page => {
        if (!live) return;
        setPreview(page);
      })
      .catch(err => {
        if (!live) return;
        setError(err instanceof Error ? err.message : 'Could not load delete preview.');
      })
      .finally(() => {
        if (live) setBusy(false);
      });
    return () => {
      live = false;
    };
  }, [open, projectId, interviewId]);

  const token = preview?.confirm_token || '';
  const matched = Boolean(token) && confirm.trim().toLowerCase() === token.toLowerCase();

  const apply = async () => {
    if (!projectId || !interviewId || busy) return;
    if (!token) {
      setError('Could not load the confirm code. Close this dialog and try again.');
      return;
    }
    if (!matched) {
      setError(`Type ${token} to confirm.`);
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = await flowJson<DeleteInterviewResult>(
        `/api/projects/${projectId}/interviews/${interviewId}`,
        {
          method: 'DELETE',
          body: JSON.stringify({ confirm_token: confirm.trim() }),
        }
      );
      onDeleted?.(result);
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The interview was not deleted.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="delete-interview-dialog"
        aria-describedby="delete-interview-warning"
        data-testid="delete-interview-dialog"
      >
        <div className="delete-interview-head">
          <DialogTitle className="delete-interview-title">
            {preview?.title || 'Delete interview?'}
          </DialogTitle>
          <DialogDescription className="delete-interview-lead">
            This deletes everything we hold from this interview.
          </DialogDescription>
        </div>

        <div className="delete-interview-impact" data-testid="delete-interview-impact">
          {(preview?.impact || []).map(row => (
            <div key={row.label} className="delete-interview-impact-row">
              <span>{row.label}</span>
              <span data-tone={row.tone || 'muted'}>{row.effect}</span>
            </div>
          ))}
        </div>

        <div className="delete-interview-warn" id="delete-interview-warning">
          {preview?.warning ||
            "This can't be undone. The audit log keeps a line saying it was deleted, with no content."}
        </div>

        <div className="delete-interview-foot">
          <Input
            className="delete-interview-confirm"
            aria-label={`Type ${token || 'the code'} to confirm`}
            placeholder={token ? `Type ${token} to confirm` : 'Type the code to confirm'}
            value={confirm}
            disabled={busy || !token}
            onChange={event => setConfirm(event.target.value)}
            data-testid="delete-interview-confirm"
          />
          {error ? <p className="delete-interview-error">{error}</p> : null}
          <div className="delete-interview-actions">
            <Button
              type="button"
              className="delete-interview-secondary"
              disabled={busy}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              className="delete-interview-primary"
              disabled={busy || !preview}
              onClick={() => void apply()}
              data-testid="delete-interview-submit"
            >
              Delete interview
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
