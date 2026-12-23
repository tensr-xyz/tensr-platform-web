'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { Button } from '@/components/atoms/button';
import { Label } from '@/components/atoms/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/atoms/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/molecules/dialog';
import { Loader } from '@/components/molecules/loading';
import { useDatasetAudiences } from '@/hooks/api/use-project-data';
import { useWorkspaceDataset } from '@/hooks/use-workspace-dataset';
import { openAnalysisResultTab } from '@/lib/open-analysis-result-tab';
import { runDatasetAnalysis } from '@/lib/workspace-analysis';
import { useAnalysisSetupStore } from '@/stores/analysis-setup-store';

type AudienceChoice = {
  name: string;
  label: string;
  filter: { combine?: string; filters?: unknown[] };
};

/** Search analyses → Standout stats: profile one saved audience across the file. */
export function StandoutStatsDialog({ children }: { children: ReactNode }) {
  const { datasetId, tabName } = useWorkspaceDataset();
  const audiencesQuery = useDatasetAudiences(datasetId);
  const [open, setOpen] = useState(false);
  const [audienceName, setAudienceName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const audiences = useMemo(() => {
    const rows = audiencesQuery.data?.audiences ?? [];
    return rows.flatMap((row): AudienceChoice[] => {
      const name = String(row.name || '').trim();
      const filter = row.filter;
      if (!name || !filter || typeof filter !== 'object') return [];
      return [
        {
          name,
          label: String(row.label || name).trim() || name,
          filter,
        },
      ];
    });
  }, [audiencesQuery.data]);

  const picked = audiences.find(row => row.name === audienceName) ?? null;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="standout-stats-dialog max-w-lg">
        <DialogHeader>
          <DialogTitle>Standout stats</DialogTitle>
          <DialogDescription>
            Scan every question for answers that stand out for one saved audience, compared with the
            rest of the file.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Audience</Label>
            {audiencesQuery.isPending ? (
              <Loader size="sm" message="Loading audiences…" />
            ) : audiences.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Save an audience on this file, then run standout stats.
              </p>
            ) : (
              <Select
                value={audienceName || '__none__'}
                onValueChange={next => setAudienceName(next === '__none__' ? '' : next)}
              >
                <SelectTrigger className="w-full text-sm" aria-label="Audience">
                  <SelectValue placeholder="Choose an audience" />
                </SelectTrigger>
                <SelectContent className="z-[250]">
                  <SelectItem value="__none__">Choose an audience</SelectItem>
                  {audiences.map(row => (
                    <SelectItem key={row.name} value={row.name}>
                      {row.label}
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
            disabled={busy || !datasetId || !picked}
            onClick={async () => {
              if (!datasetId || !picked) return;
              setBusy(true);
              setError(null);
              try {
                const body = {
                  audience_filter: picked.filter,
                  audience_label: picked.label,
                  audience_matched: true,
                };
                const envelope = await runDatasetAnalysis(datasetId, 'standout_stats', body);
                const runId = String(envelope.run_id || '');
                if (runId) {
                  useAnalysisSetupStore.getState().noteRun({
                    op: 'standout_stats',
                    runId,
                    datasetId,
                  });
                }
                const tabId = openAnalysisResultTab({
                  op: 'standout_stats',
                  envelope,
                  parameters: body,
                  sourceDatasetId: datasetId,
                  sourceTabName: tabName,
                });
                if (!tabId) {
                  throw new Error('Standout stats did not return a result.');
                }
                setOpen(false);
              } catch (err) {
                setError(err instanceof Error ? err.message : String(err));
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? 'Scanning…' : 'Run'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
