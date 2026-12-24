'use client';

/**
 * I13 · Export interviews (TEN-307 C94). Pseudonyms on; coded passages + quote deck.
 */
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { downloadJobFile, pollDatasetJob, type DatasetJob } from '@/lib/dataset-job';
import { flowJson } from '@/lib/flow-api';
import './interview-export-dialog.css';

export type InterviewExportKind =
  | 'coded_passages'
  | 'quotes_deck'
  | 'transcripts_docx'
  | 'transcript_summaries';

const OPTIONS: { id: InterviewExportKind; title: string; detail: string }[] = [
  {
    id: 'coded_passages',
    title: 'Coded passages · .xlsx',
    detail: 'One row per passage, codes, time, link back',
  },
  {
    id: 'quotes_deck',
    title: 'Quotes · .pptx',
    detail: 'One slide per quote, pseudonyms only',
  },
  {
    id: 'transcripts_docx',
    title: 'Transcripts · .docx',
    detail: 'Every language, speakers and timestamps',
  },
  {
    id: 'transcript_summaries',
    title: 'Summaries · .docx',
    detail: 'One summary Word file per interview',
  },
];

export function interviewExportFilename(kinds: InterviewExportKind[]): string {
  if (kinds.length === 1 && kinds[0] === 'coded_passages') return 'interview-passages.xlsx';
  if (kinds.length === 1 && kinds[0] === 'quotes_deck') return 'interview-quotes.pptx';
  if (kinds.length === 1 && kinds[0] === 'transcripts_docx') return 'transcripts.zip';
  if (kinds.length === 1 && kinds[0] === 'transcript_summaries') return 'interview-summaries.zip';
  return 'interview-export.zip';
}

export function InterviewExportDialog({
  open,
  onOpenChange,
  projectId,
  interviewCount = 0,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  interviewCount?: number;
}) {
  const [kinds, setKinds] = useState<InterviewExportKind[]>(['coded_passages', 'quotes_deck']);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedCount = kinds.length;
  const subtitle = useMemo(
    () => `${interviewCount || 0} interview${interviewCount === 1 ? '' : 's'} · pseudonyms on`,
    [interviewCount]
  );

  const toggle = (id: InterviewExportKind) => {
    setKinds(current =>
      current.includes(id) ? current.filter(item => item !== id) : [...current, id]
    );
  };

  const runExport = async () => {
    if (!kinds.length) {
      setError('Pick at least one file.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      // The export route starts a file job and returns the job, never the spreadsheet.
      const started = await flowJson<DatasetJob>(`/api/projects/${projectId}/interviews/export`, {
        method: 'POST',
        body: JSON.stringify({ kinds }),
      });
      const jobId = String(started.job_id || '').trim();
      if (!jobId) throw new Error('The export did not start. Try again.');
      const finished = await pollDatasetJob(projectId, {
        ...started,
        poll_url: `/api/projects/${encodeURIComponent(projectId)}/jobs/${encodeURIComponent(jobId)}`,
      });
      await downloadJobFile(finished, finished.filename || interviewExportFilename(kinds));
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="interview-export-dialog" aria-describedby="interview-export-desc">
        <DialogTitle>Export interviews</DialogTitle>
        <DialogDescription id="interview-export-desc">{subtitle}</DialogDescription>
        <ul className="interview-export-list">
          {OPTIONS.map(option => {
            const checked = kinds.includes(option.id);
            return (
              <li key={option.id}>
                <label className="interview-export-row">
                  <Checkbox
                    checked={checked}
                    onCheckedChange={() => toggle(option.id)}
                    aria-label={option.title}
                  />
                  <span>
                    <strong>{option.title}</strong>
                    <span className="flow-muted">{option.detail}</span>
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
        {error ? <p className="flow-error">{error}</p> : null}
        <div className="interview-export-foot">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            className="flow-btn primary"
            disabled={busy || selectedCount === 0}
            onClick={() => void runExport()}
          >
            {busy ? 'Exporting…' : `Export ${selectedCount} file${selectedCount === 1 ? '' : 's'}`}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
