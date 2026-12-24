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

/** Search analyses → Table of differences: wave vs wave, or each segment vs total. */
export function TableOfDifferencesDialog({ children }: { children: ReactNode }) {
  const { datasetId, columns, options, loadingColumns, tabName } = useWorkspaceDataset();
  const [open, setOpen] = useState(false);
  const [group, setGroup] = useState('');
  const [mode, setMode] = useState<'waves' | 'total'>('waves');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const offered = useMemo(() => columns, [columns]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Table of differences</DialogTitle>
          <DialogDescription>
            Compare two waves, or each segment with the total. Each question shows the difference
            and whether it is significant.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Wave or segment</Label>
            {loadingColumns ? (
              <Loader size="sm" message="Loading columns…" />
            ) : (
              <Select
                value={group || '__none__'}
                onValueChange={next => setGroup(next === '__none__' ? '' : next)}
              >
                <SelectTrigger className="w-full text-sm">
                  <SelectValue placeholder="Choose a column" />
                </SelectTrigger>
                <SelectContent className="z-[250]">
                  <SelectItem value="__none__">Choose a column</SelectItem>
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
            <Label>Compare</Label>
            <Select value={mode} onValueChange={next => setMode(next as 'waves' | 'total')}>
              <SelectTrigger className="w-full text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="z-[250]">
                <SelectItem value="waves">Two sides</SelectItem>
                <SelectItem value="total">Each segment vs total</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </div>
        <DialogFooter>
          <Button
            type="button"
            disabled={busy || !datasetId || !group}
            onClick={async () => {
              if (!datasetId || !group) return;
              setBusy(true);
              setError(null);
              try {
                const body = {
                  group_column: group,
                  compare_to_total: mode === 'total',
                };
                const payload = await apiClient.datasets.analyze.run(
                  datasetId,
                  'table_of_differences',
                  body
                );
                const run = techniqueRun(payload, {
                  op: 'table_of_differences',
                  parameters: body,
                });
                const runId = String((payload as { run_id?: string }).run_id || '');
                if (runId) {
                  useAnalysisSetupStore.getState().noteRun({
                    op: 'table_of_differences',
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
            {busy ? 'Comparing…' : 'Run'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
