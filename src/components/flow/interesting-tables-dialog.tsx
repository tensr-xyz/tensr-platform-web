'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { Button } from '@/components/atoms/button';
import { Label } from '@/components/atoms/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/molecules/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/atoms/select';
import { Loader } from '@/components/molecules/loading';
import { apiClient } from '@/lib/api-client';
import { useWorkspaceDataset } from '@/hooks/use-workspace-dataset';
import { labelFor } from '@/lib/dialog-columns';
import { openSurveyTechniqueReport, techniqueRun } from '@/lib/survey-technique-report';
import { useAnalysisSetupStore } from '@/stores/analysis-setup-store';
import '@/components/flow/interesting-tables-dialog.css';

/** Search analyses → Interesting tables: rank every question × banner. */
export function InterestingTablesDialog({ children }: { children: ReactNode }) {
  const { datasetId, columns, options, loadingColumns, tabName } = useWorkspaceDataset();
  const [open, setOpen] = useState(false);
  const [banner, setBanner] = useState('');
  const [topN, setTopN] = useState('10');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const offered = useMemo(() => columns, [columns]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="interesting-tables-dialog max-w-lg">
        <DialogHeader>
          <DialogTitle>Interesting tables</DialogTitle>
          <DialogDescription className="interesting-tables-copy">
            Cross every question by one banner, rank by significance then effect size, and show the
            top list. Non-significant questions sit below a line.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Banner</Label>
            {loadingColumns ? (
              <Loader size="sm" message="Loading columns…" />
            ) : (
              <Select
                value={banner || '__none__'}
                onValueChange={next => setBanner(next === '__none__' ? '' : next)}
              >
                <SelectTrigger className="w-full text-sm">
                  <SelectValue placeholder="Choose a banner" />
                </SelectTrigger>
                <SelectContent className="z-[250]">
                  <SelectItem value="__none__">Choose a banner</SelectItem>
                  {offered.map(column => (
                    <SelectItem key={column} value={column}>
                      {options ? labelFor(options, column) : column}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
          <div>
            <Label>How many to show</Label>
            <Select value={topN} onValueChange={setTopN}>
              <SelectTrigger className="w-full text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="z-[250]">
                {['5', '10', '20'].map(n => (
                  <SelectItem key={n} value={n}>
                    Top {n}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </div>
        <DialogFooter>
          <Button
            type="button"
            disabled={busy || !datasetId || !banner}
            onClick={async () => {
              if (!datasetId || !banner) return;
              setBusy(true);
              setError(null);
              try {
                const body = {
                  banner_column: banner,
                  top_n: Number(topN) || 10,
                };
                const payload = await apiClient.datasets.analyze.run(
                  datasetId,
                  'interesting_tables',
                  body
                );
                const run = techniqueRun(payload, {
                  op: 'interesting_tables',
                  parameters: body,
                });
                const runId = String((payload as { run_id?: string }).run_id || '');
                if (runId) {
                  useAnalysisSetupStore.getState().noteRun({
                    op: 'interesting_tables',
                    runId,
                    datasetId,
                  });
                }
                openSurveyTechniqueReport({
                  datasetId,
                  op: run.reportRequest.op,
                  parameters: run.reportRequest.parameters,
                  response: run.payload,
                  sourceTabName: tabName,
                });
                setOpen(false);
              } catch (err) {
                setError(err instanceof Error ? err.message : String(err));
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? 'Ranking…' : 'Run'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
