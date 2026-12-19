'use client';

/**
 * Project header → Import (Paper: TEN-158 · Project header · Import).
 * One entry for Add data formats and SPSS paste → new version.
 */

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { ConnectSurveyDialog } from '@/components/flow/connect-survey-dialog';
import { getStytchBearerForTensrApi } from '@/utils/auth';
import { flowJson } from '@/lib/flow-api';
import type { PlatformPullResult } from '@/lib/survey-connectors';
import './project-import-dialog.css';

export function ProjectImportDialog({
  open,
  onOpenChange,
  datasetId,
  onImported,
  onChooseFile,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  datasetId?: string | null;
  onImported: (result: PlatformPullResult) => void | Promise<void>;
  onChooseFile?: () => void;
}) {
  const [syntaxOpen, setSyntaxOpen] = useState(false);
  const [syntax, setSyntax] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) {
      setSyntaxOpen(false);
      setSyntax('');
      setMessage('');
      setError('');
    }
  }, [open]);

  const applySyntax = async () => {
    if (!datasetId) {
      setError('Open a data file first, then paste SPSS syntax.');
      return;
    }
    const token = getStytchBearerForTensrApi();
    if (!token) {
      setError('Sign in to apply SPSS syntax.');
      return;
    }
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const body = await flowJson<{
        dataset_id?: string;
        n_ops?: number;
        n_unsupported?: number;
        unsupported?: { code?: string; command?: string; reason?: string }[];
        notes?: string[];
      }>(`/datasets/${datasetId}/sps/apply`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ syntax, apply: true }),
      });
      const skipped = (body.unsupported || []).map(item => {
        const command = String(item.command || item.code || 'unknown').trim();
        const reason = String(item.reason || '').trim();
        return reason ? `${command} — ${reason}` : command;
      });
      const failed = (body.notes || []).filter(note => /could not run|skipped/i.test(String(note)));
      const lines = [
        `Applied ${body.n_ops || 0} command${(body.n_ops || 0) === 1 ? '' : 's'} as a new version.`,
      ];
      if (skipped.length) {
        lines.push(`Skipped ${skipped.length}:`);
        lines.push(...skipped);
      }
      if (failed.length) lines.push(...failed.map(note => String(note)));
      setMessage(lines.join('\n'));
      await onImported({
        dataset_id: String(body.dataset_id || datasetId),
        name: 'From SPSS syntax',
      } as PlatformPullResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not apply that syntax.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <ConnectSurveyDialog
        open={open && !syntaxOpen}
        onOpenChange={next => {
          if (!next) onOpenChange(false);
        }}
        title="Import"
        onPulled={async result => {
          await onImported(result);
          onOpenChange(false);
        }}
        onChooseFile={() => {
          onChooseFile?.();
          onOpenChange(false);
        }}
        footerSlot={
          <Button
            type="button"
            className="flow-btn"
            data-testid="import-paste-sps"
            onClick={() => setSyntaxOpen(true)}
          >
            Paste SPSS syntax
          </Button>
        }
      />
      <Dialog
        open={open && syntaxOpen}
        onOpenChange={next => {
          if (!next) {
            setSyntaxOpen(false);
            onOpenChange(false);
          }
        }}
      >
        <DialogContent className="project-import-dialog">
          <DialogHeader>
            <DialogTitle>Import · SPSS syntax</DialogTitle>
            <DialogDescription>
              Paste syntax. Supported commands become a new version; unsupported lines are listed.
            </DialogDescription>
          </DialogHeader>
          <div className="project-import-switch">
            <Button type="button" className="flow-btn" onClick={() => setSyntaxOpen(false)}>
              Files and connectors
            </Button>
          </div>
          <Textarea
            className="project-import-syntax"
            value={syntax}
            onChange={event => setSyntax(event.target.value)}
            placeholder={
              "WEIGHT BY wt.\nVARIABLE LABELS sat 'Overall satisfaction'.\nRECODE sat (1,2=1) (3=2) INTO sat3."
            }
            rows={12}
          />
          {error ? <p className="project-import-error">{error}</p> : null}
          {message ? (
            <pre className="project-import-note" data-testid="sps-apply-summary">
              {message}
            </pre>
          ) : null}
          <div className="project-import-actions">
            <Button type="button" className="flow-btn" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              className="flow-btn primary"
              disabled={busy || !syntax.trim()}
              onClick={() => void applySyntax()}
            >
              {busy ? 'Applying…' : 'Apply as new version'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
