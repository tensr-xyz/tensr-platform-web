import { ReactNode, useEffect, useMemo, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogTrigger,
} from '@/components/molecules/dialog';
import { Alert, AlertDescription } from '@/components/atoms/alert';
import { Button } from '@/components/atoms/button';
import { Checkbox } from '@/components/atoms/checkbox';
import { Input } from '@/components/atoms/input';
import { Label } from '@/components/atoms/label';
import { RadioGroup, RadioGroupItem } from '@/components/atoms/radio-group';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/atoms/select';
import { useRouter } from 'next/navigation';
import { getAccessToken, getTensrApiHeaders } from '@/utils/auth';
import { apiClient } from '@/lib/api-client';
import {
  mergeDatasets,
  type DerivedDatasetResult,
  type MergePreviewResult,
  type MergeReport,
} from '@/lib/dataset-data-ops';
import { columnNamesFromSchemaResponse, schemaColumnsFromResponse } from '@/lib/dataset-schema';
import { tensrApiUrl } from '@/lib/tensr-api-url';
import { getDatasetIdFromTab, WORKSPACE_DATASET_REQUIRED } from '@/lib/workspace-dataset';
import { mergeUnmatchedReportLines } from '@/lib/merge-unmatched-report';
import { pickObviousIdColumn } from '@/lib/obvious-id-column';
import { derivedWorkspacePath } from '@/lib/adopt-derived-dataset';
import { showDerivedResult } from '@/lib/show-derived-result';
import { useTabsStore } from '@/stores/tabs-store';

type JoinHow = 'inner' | 'left' | 'right' | 'outer';
type MergeMode = 'stack' | 'add_variables' | JoinHow;

interface MergeDatasetProps {
  children: ReactNode;
}

const SYSTEM_COLUMNS = new Set(['_row_uid', '_source_row_uids', '_weight']);

function isPreview(value: DerivedDatasetResult | MergePreviewResult): value is MergePreviewResult {
  return (value as MergePreviewResult).preview === true;
}

export const MergeDatasetDialog = ({ children }: MergeDatasetProps) => {
  const router = useRouter();
  const token = getAccessToken();
  const [open, setOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<MergeMode>('inner');
  const [secondaryDataset, setSecondaryDataset] = useState<string>('');
  const [stackIds, setStackIds] = useState<string[]>([]);
  const [datasetOptions, setDatasetOptions] = useState<
    { id: string; name: string; updatedAt?: string }[]
  >([]);
  const [datasetQuery, setDatasetQuery] = useState('');
  const [keyOptions, setKeyOptions] = useState<{ name: string; label: string }[]>([]);
  const [keyMap, setKeyMap] = useState<Record<string, string>>({});
  const [keys, setKeys] = useState<string[]>([]);
  const [report, setReport] = useState<MergeReport | null>(null);
  const [previewStamp, setPreviewStamp] = useState<string>('');
  const { tabs, activeTabId } = useTabsStore();
  const activeTab = tabs.find(t => t.id === activeTabId);
  const primaryDatasetId = getDatasetIdFromTab(activeTab);
  const keyed = mode !== 'stack' && mode !== 'add_variables';
  const addVariables = mode === 'add_variables';
  const radioKind = mode === 'stack' ? 'stack' : addVariables ? 'add_variables' : 'join';
  const stamp = useMemo(
    () => JSON.stringify({ secondaryDataset, stackIds, mode, keys, keyMap }),
    [secondaryDataset, stackIds, mode, keys, keyMap]
  );
  const previewReady = report !== null && previewStamp === stamp;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const rows = await apiClient.projects.list();
        if (cancelled) return;
        setDatasetOptions(
          rows
            .filter(r => r.id && r.id !== primaryDatasetId)
            .map(r => ({
              id: String(r.id),
              name: String(r.name || r.id),
              updatedAt: String((r as { updatedAt?: string }).updatedAt || ''),
            }))
        );
      } catch {
        if (!cancelled) setDatasetOptions([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [primaryDatasetId]);

  useEffect(() => {
    if (!primaryDatasetId || !secondaryDataset) {
      setKeyOptions([]);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const headers = {
          ...getTensrApiHeaders(),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        };
        const [leftRes, rightRes] = await Promise.all([
          fetch(tensrApiUrl(`/datasets/${primaryDatasetId}/schema`), { headers }),
          fetch(tensrApiUrl(`/datasets/${secondaryDataset}/schema`), { headers }),
        ]);
        if (!leftRes.ok || !rightRes.ok) throw new Error('Could not load columns');
        const [leftJson, rightJson] = await Promise.all([leftRes.json(), rightRes.json()]);
        const nameKey = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '');
        const leftNames = columnNamesFromSchemaResponse(leftJson).filter(
          name => !SYSTEM_COLUMNS.has(name)
        );
        const rightNames = columnNamesFromSchemaResponse(rightJson).filter(
          name => !SYSTEM_COLUMNS.has(name)
        );
        const rightSet = new Set(rightNames);
        const aliases: Record<string, string> = {};
        const options = leftNames.flatMap(name => {
          if (rightSet.has(name)) return [{ name, label: name }];
          const match = rightNames.filter(right => nameKey(right) === nameKey(name));
          if (match.length !== 1) return [];
          aliases[name] = match[0];
          return [{ name, label: `${name} ↔ ${match[0]}` }];
        });
        const shared = options.map(option => option.name);
        if (!cancelled) {
          setKeyOptions(options);
          setKeyMap(aliases);
          const obvious = pickObviousIdColumn(
            schemaColumnsFromResponse(leftJson).filter(column => shared.includes(column.name))
          );
          if (obvious) {
            setMode(prev => (prev === 'add_variables' ? 'inner' : prev));
            setKeys(prev => {
              const kept = prev.filter(key => shared.includes(key));
              return kept.length ? kept : [obvious];
            });
          } else {
            setKeys(prev => prev.filter(key => shared.includes(key)));
          }
        }
      } catch {
        if (!cancelled) setKeyOptions([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [primaryDatasetId, secondaryDataset, token]);

  const stackSources = () =>
    stackIds.map(id => ({
      dataset_id: id,
      label: datasetOptions.find(option => option.id === id)?.name || '',
    }));

  const payload = () => ({
    secondary_dataset_id: mode === 'stack' ? undefined : secondaryDataset,
    sources: mode === 'stack' ? stackSources() : undefined,
    merge_type: mode,
    keys: keyed ? keys : [],
    key_map: keyed
      ? Object.fromEntries(keys.filter(key => keyMap[key]).map(key => [key, keyMap[key]]))
      : {},
  });

  const handlePreview = async () => {
    try {
      setIsLoading(true);
      setError(null);
      setReport(null);
      if (!primaryDatasetId) throw new Error(WORKSPACE_DATASET_REQUIRED);
      if (mode === 'stack' ? stackIds.length === 0 : !secondaryDataset) {
        throw new Error(
          mode === 'stack'
            ? 'Select at least one dataset to stack'
            : 'Select a second dataset to merge'
        );
      }
      if (keyed && keys.length === 0) throw new Error('Select at least one key');
      const response = await mergeDatasets(
        primaryDatasetId,
        { ...payload(), preview: true },
        token
      );
      if (!isPreview(response)) throw new Error('Preview did not return a match report');
      setReport(response.merge_report);
      setPreviewStamp(stamp);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to preview merge');
    } finally {
      setIsLoading(false);
    }
  };

  const handleMerge = async () => {
    try {
      setIsLoading(true);
      setError(null);
      if (!primaryDatasetId) throw new Error(WORKSPACE_DATASET_REQUIRED);
      if (!previewReady) throw new Error('Preview the unmatched rows before merging');
      const response = await mergeDatasets(primaryDatasetId, payload(), token);
      if (
        isPreview(response) ||
        !('dataset_id' in response) ||
        response.dataset_id === primaryDatasetId
      ) {
        throw new Error('Merge did not save a dataset');
      }
      try {
        showDerivedResult('merge_datasets', response, payload());
      } catch {
        // The route change below opens the saved dataset.
      }
      router.replace(derivedWorkspacePath(response.dataset_id, response.original_filename));
      setOpen(false);
      setReport(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to merge datasets');
    } finally {
      setIsLoading(false);
    }
  };

  const toggleKey = (name: string) => {
    setKeys(prev => (prev.includes(name) ? prev.filter(key => key !== name) : [...prev, name]));
    setReport(null);
  };

  const toggleStack = (id: string) => {
    setStackIds(prev => (prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]));
    setReport(null);
  };

  const visibleDatasets = datasetOptions.filter(opt => {
    const q = datasetQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      opt.name.toLowerCase().includes(q) ||
      opt.id.toLowerCase().includes(q) ||
      (opt.updatedAt || '').toLowerCase().includes(q)
    );
  });

  const datasetLabel = (opt: { id: string; name: string; updatedAt?: string }) => {
    const shared = datasetOptions.filter(other => other.name === opt.name).length > 1;
    const when = opt.updatedAt ? opt.updatedAt.slice(0, 10) : '';
    return shared ? `${opt.name} · ${when || 'undated'} · ${opt.id.slice(0, 8)}` : opt.name;
  };

  return (
    <Dialog
      open={open}
      onOpenChange={next => {
        if (!next && isLoading) return;
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>Merge Datasets</DialogTitle>
          <p className="text-sm text-muted-foreground">
            Stack or append rows from another file, or join on a key. Use Fuse Waves when the files
            are waves of one survey, and Fuse Datasets when the same people are in more than one
            file.
          </p>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Merge type</Label>
            <RadioGroup
              value={radioKind}
              onValueChange={value => {
                if (value === 'stack') setMode('stack');
                else if (value === 'add_variables') setMode('add_variables');
                else setMode(keyed ? (mode as JoinHow) : 'inner');
                setReport(null);
              }}
            >
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="join" id="join" />
                <Label htmlFor="join">Join on keys</Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="add_variables" id="add_variables" />
                <Label htmlFor="add_variables">Add variables (side by side)</Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="stack" id="stack" />
                <Label htmlFor="stack">Stack rows (union columns)</Label>
              </div>
            </RadioGroup>
          </div>

          {addVariables && (
            <Alert>
              <AlertDescription>
                Rows are matched by position, not by a key. Both files must have the same number of
                rows.
              </AlertDescription>
            </Alert>
          )}

          {keyed && (
            <div className="space-y-2">
              <Label>Join type</Label>
              <Select
                value={mode}
                onValueChange={value => {
                  setMode(value as JoinHow);
                  setReport(null);
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="inner">Inner</SelectItem>
                  <SelectItem value="left">Left</SelectItem>
                  <SelectItem value="right">Right</SelectItem>
                  <SelectItem value="outer">Outer</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="space-y-2">
            <Label>{mode === 'stack' ? 'Datasets to stack' : 'Second dataset'}</Label>
            <Input
              inputSize="sm"
              value={datasetQuery}
              onChange={event => setDatasetQuery(event.target.value)}
              placeholder="Search by name, date, or id"
              className="w-full text-sm"
            />
            {mode === 'stack' ? (
              <div className="max-h-40 space-y-1 overflow-auto rounded border p-2">
                {visibleDatasets.length === 0 && (
                  <p className="text-sm text-muted-foreground">
                    No other datasets in this workspace.
                  </p>
                )}
                {visibleDatasets.map(opt => (
                  <label key={opt.id} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={stackIds.includes(opt.id)}
                      onCheckedChange={() => toggleStack(opt.id)}
                    />
                    {datasetLabel(opt)}
                  </label>
                ))}
              </div>
            ) : (
              <Select
                value={secondaryDataset}
                onValueChange={value => {
                  setSecondaryDataset(value);
                  setKeys([]);
                  setReport(null);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Choose dataset" />
                </SelectTrigger>
                <SelectContent position="popper" className="max-h-64">
                  {visibleDatasets.map(opt => (
                    <SelectItem key={opt.id} value={opt.id}>
                      {datasetLabel(opt)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          {keyed && (
            <div className="space-y-2">
              <Label>Keys</Label>
              <div className="max-h-36 space-y-1 overflow-auto rounded border p-2">
                {keyOptions.length === 0 && (
                  <p className="text-sm text-muted-foreground">No shared columns yet.</p>
                )}
                {keyOptions.map(option => (
                  <label key={option.name} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={keys.includes(option.name)}
                      onCheckedChange={() => toggleKey(option.name)}
                    />
                    {option.label}
                  </label>
                ))}
              </div>
            </div>
          )}

          {report && (
            <div className="space-y-1 rounded border p-2 text-sm">
              {mergeUnmatchedReportLines(report, keyed).map(line => (
                <p key={line}>{line}</p>
              ))}
            </div>
          )}

          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
        </div>

        <DialogFooter>
          <Button type="button" onClick={handlePreview} disabled={isLoading || !primaryDatasetId}>
            {isLoading ? 'Working...' : 'Preview match'}
          </Button>
          <Button type="button" onClick={handleMerge} disabled={isLoading || !previewReady}>
            Merge datasets
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
