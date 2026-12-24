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

/** Search analyses → Table of means: numeric questions, optional group. */
export function TableOfMeansDialog({ children }: { children: ReactNode }) {
  const { datasetId, columns, options, loadingColumns, tabName } = useWorkspaceDataset();
  const [open, setOpen] = useState(false);
  const [group, setGroup] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const offered = useMemo(() => columns, [columns]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Table of means</DialogTitle>
          <DialogDescription>
            Means of the numeric questions. Choose a group to split the means, or leave it empty for
            one mean per question.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Group (optional)</Label>
            {loadingColumns ? (
              <Loader size="sm" message="Loading columns…" />
            ) : (
              <Select
                value={group || '__none__'}
                onValueChange={next => setGroup(next === '__none__' ? '' : next)}
              >
                <SelectTrigger className="w-full text-sm">
                  <SelectValue placeholder="No group" />
                </SelectTrigger>
                <SelectContent className="z-[250]">
                  <SelectItem value="__none__">No group</SelectItem>
                  {offered.map(column => (
                    <SelectItem key={column} value={column}>
                      {options ? labelFor(options, column) : column}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </div>
        <DialogFooter>
          <Button
            type="button"
            disabled={busy || !datasetId}
            onClick={async () => {
              if (!datasetId) return;
              setBusy(true);
              setError(null);
              try {
                const body = group ? { group_column: group } : {};
                const payload = await apiClient.datasets.analyze.run(
                  datasetId,
                  'table_of_means',
                  body
                );
                const run = techniqueRun(payload, {
                  op: 'table_of_means',
                  parameters: body,
                });
                const runId = String((payload as { run_id?: string }).run_id || '');
                if (runId) {
                  useAnalysisSetupStore.getState().noteRun({
                    op: 'table_of_means',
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
            {busy ? 'Averaging…' : 'Run'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
