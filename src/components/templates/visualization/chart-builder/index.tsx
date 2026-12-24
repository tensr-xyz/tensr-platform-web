'use client';

import { ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/molecules/dialog';
import { Alert, AlertDescription } from '@/components/atoms/alert';
import { Button } from '@/components/atoms/button';
import { Checkbox } from '@/components/atoms/checkbox';
import { Label } from '@/components/atoms/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/atoms/select';
import { ReportChart } from '@/components/molecules/report-chart';
import { useWorkspaceDataset } from '@/hooks/use-workspace-dataset';
import {
  builderColumns,
  defaultChartWeight,
  defaultMultivariateColumns,
  defaultSankeyColumns,
  metadataLabels,
  orderColumnsForChart,
  weightChoicesFor,
  yesNoColumnsFromMetadata,
  type ChartMetadata,
} from '@/lib/chart-builder-columns';
import { openAnalysisResultTab } from '@/lib/open-analysis-result-tab';
import { chartBuilderParameters } from '@/lib/chart-builder-parameters';
import {
  buildChartFromDataset,
  chartColumnRoles,
  chartKindForPaletteKind,
  loadFilteredChartRows,
  PALETTE_MENU_TO_KIND,
  type ErrorBarKind,
} from '@/lib/agent-chart-from-dataset';
import type { AnalysisReportChart } from '@/lib/analysis-report-types';
import { apiClient } from '@/lib/api-client';
import { ApiRequestError } from '@/lib/api-error';
import { useAnalysisSetupStore } from '@/stores/analysis-setup-store';
import './chart-builder-attributes.css';
import './chart-builder-preview.css';

type Props = { children: ReactNode; chartMenuName?: string };

export function ChartBuilderDialog({ children, chartMenuName = 'Bar Chart' }: Props) {
  const {
    datasetId,
    columns: columnNames,
    options: columnLabelOptions,
    schema,
    tab: sheetTab,
    tabName,
  } = useWorkspaceDataset();
  const kind = PALETTE_MENU_TO_KIND[chartMenuName];
  const [meta, setMeta] = useState<{ datasetId: string; data: ChartMetadata } | null>(null);
  const metadata = meta && meta.datasetId === datasetId ? meta.data : null;
  const [metaSettled, setMetaSettled] = useState(false);
  const labels = useMemo(() => {
    const merged = metadataLabels(metadata);
    for (const option of columnLabelOptions ?? []) {
      if (option.label && option.label !== option.name) merged.set(option.name, option.label);
    }
    return merged;
  }, [metadata, columnLabelOptions]);
  const flagged = useMemo(() => yesNoColumnsFromMetadata(metadata), [metadata]);
  const numericIds = useMemo(() => {
    const ids = new Set<string>();
    for (const option of columnLabelOptions ?? []) {
      if (option.numeric) ids.add(option.name);
    }
    return ids;
  }, [columnLabelOptions]);
  const columns = useMemo(
    () =>
      orderColumnsForChart(
        kind,
        builderColumns(columnNames, sheetTab?.data?.initialColumns, labels),
        sheetTab?.data?.initialData as Record<string, unknown>[] | undefined,
        flagged,
        numericIds
      ),
    [
      columnNames,
      kind,
      labels,
      flagged,
      numericIds,
      sheetTab?.data?.initialColumns,
      sheetTab?.data?.initialData,
    ]
  );
  const multivariateDefaults = useMemo(() => {
    if (kind !== 'palm' && kind !== 'parallel') return null;
    return defaultMultivariateColumns(columns, numericIds);
  }, [kind, columns, numericIds]);
  const sankeyDefaults = useMemo(() => {
    if (kind !== 'sankey') return null;
    const byName = new Map((metadata?.columns ?? []).map(column => [column.name, column]));
    for (const column of schema ?? []) {
      const current = byName.get(column.name) ?? { name: column.name };
      byName.set(column.name, {
        ...current,
        label: current.label ?? column.label,
        value_labels: current.value_labels ?? column.value_labels,
        missing_count: current.missing_count ?? column.missing_count,
        n_unique: current.n_unique ?? column.n_unique,
        n_rows: current.n_rows ?? column.n_rows,
        role: current.role ?? column.role,
        column_kind: current.column_kind ?? column.column_kind,
        column_type: current.column_type ?? column.column_type,
        type: current.type ?? column.type,
        open_end: current.open_end ?? column.open_end,
      });
    }
    const merged: ChartMetadata = {
      ...(metadata ?? {}),
      columns: [...byName.values()],
    };
    return defaultSankeyColumns(
      columns,
      merged,
      schema?.find(column => typeof column.n_rows === 'number')?.n_rows ?? undefined,
      sheetTab?.data?.initialData as Record<string, unknown>[] | undefined
    );
  }, [kind, columns, metadata, schema, sheetTab?.data?.initialData]);
  const [xCol, setXCol] = useState('');
  const [yCol, setYCol] = useState('');
  const [errorBars, setErrorBars] = useState<ErrorBarKind>('none');
  const [weightCol, setWeightCol] = useState('__none__');
  const [labelCol, setLabelCol] = useState('');
  const [attrCols, setAttrCols] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<AnalysisReportChart | null>(null);
  const weightTouchedRef = useRef(false);

  useEffect(() => {
    setXCol('');
    setYCol('');
    setLabelCol('');
    setAttrCols([]);
    setPreview(null);
    weightTouchedRef.current = false;
    setWeightCol('__none__');
    setMetaSettled(false);
  }, [datasetId]);

  useEffect(() => {
    if (!datasetId) return;
    let cancelled = false;
    setMetaSettled(false);
    void apiClient.datasets
      .getMetadata(datasetId)
      .then(meta => {
        if (cancelled) return;
        setMeta({ datasetId, data: meta as ChartMetadata });
        if (weightTouchedRef.current) return;
        setWeightCol(defaultChartWeight(meta.active_weight_column));
        setMetaSettled(true);
      })
      .catch(() => {
        if (!cancelled) setMetaSettled(true);
      });
    return () => {
      cancelled = true;
    };
  }, [datasetId]);

  const weightChoices = useMemo(() => {
    const offered = weightChoicesFor(columns, metadata, metadata?.active_weight_column, labels);
    if (weightCol === '__none__' || offered.some(c => c.id === weightCol)) return offered;
    return [...offered, { id: weightCol, header: labels.get(weightCol) || weightCol }];
  }, [columns, metadata, labels, weightCol]);
  const roles = chartColumnRoles(kind);
  const needsLabel = Boolean(roles.label);
  const needsAttributes = Boolean(roles.attributes);
  const defaultX = xCol || sankeyDefaults?.x || multivariateDefaults?.x || columns[0]?.id;
  const defaultY =
    yCol || sankeyDefaults?.y || multivariateDefaults?.y || columns[1]?.id || columns[0]?.id;
  const attributeChoices = useMemo(() => {
    const x = defaultX;
    const y = defaultY;
    return columns.filter(column => column.id !== x && column.id !== y);
  }, [columns, defaultX, defaultY]);

  const run = async () => {
    if (!kind) {
      setError('That chart is not available.');
      return;
    }
    if (!columns.length) {
      setError('Open a dataset first');
      return;
    }
    const x = defaultX;
    const y = defaultY;
    if (!x || !y) {
      setError('Select an X axis column');
      return;
    }
    if (!datasetId) {
      setError('Dataset id not available');
      return;
    }
    if (!metaSettled) {
      setError('The project weight is not ready yet');
      return;
    }
    const label = needsLabel ? labelCol || columns[2]?.id || columns[0]?.id : undefined;
    if (needsLabel && !label) {
      setError('Choose the column that names each point');
      return;
    }
    const defaultExtra =
      needsAttributes && !attrCols.length
        ? attributeChoices.slice(0, 1).map(column => column.id)
        : attrCols;
    const attributes = needsAttributes ? defaultExtra.filter(id => id && id !== x && id !== y) : [];
    if (needsAttributes && attributes.length < 1) {
      setError('Pick at least one more attribute column');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const xHeader = columns.find(column => column.id === x)?.header ?? x;
      const yHeader = columns.find(column => column.id === y)?.header ?? y;
      const attributeLabels = Object.fromEntries(
        attributes.map(id => [id, columns.find(column => column.id === id)?.header ?? id])
      );
      const filters = (sheetTab?.data?.columnFilters ?? []).map(filter => ({
        id: filter.id,
        operator: filter.value.operator,
        value: filter.value.value,
      }));
      let built;
      let rowsDataset = 0;
      let provenance: Record<string, unknown> | undefined;
      let runId = '';
      let reportFromServer: Record<string, unknown> | undefined;
      try {
        const remote = await apiClient.datasets.chartData(datasetId, {
          kind,
          x,
          y,
          x_label: xHeader,
          y_label: yHeader,
          filters,
          row_uids: sheetTab?.data?.rowUidFilter,
          weight_column: metadata ? (weightCol === '__none__' ? null : weightCol) : undefined,
          error_bars: errorBars,
          label_column: label ?? null,
          attribute_columns: attributes,
          attribute_labels: attributeLabels,
          persist: true,
        });
        built = remote.chart;
        rowsDataset = remote.n_rows_filtered;
        provenance = remote.provenance;
        runId = typeof remote.run_id === 'string' ? remote.run_id : '';
        reportFromServer =
          remote.report && typeof remote.report === 'object'
            ? (remote.report as Record<string, unknown>)
            : undefined;
      } catch (err) {
        if (!(err instanceof ApiRequestError) || err.status !== 404) throw err;
        const rows = await loadFilteredChartRows(
          datasetId,
          sheetTab?.data?.columnFilters ?? [],
          sheetTab?.data?.rowUidFilter
        );
        const weightColumn = weightCol === '__none__' ? null : weightCol;
        const prompt = `${kind} chart of ${y} by ${x}`;
        built = buildChartFromDataset(
          prompt,
          columns.map(c => ({ id: c.id, header: c.header })),
          rows,
          weightColumn,
          { kind, xId: x, yId: y, errorBars }
        );
        rowsDataset = rows.length;
      }
      if (!built || built.kind !== chartKindForPaletteKind(kind)) {
        setError('Could not build chart from selected columns');
        return;
      }
      const report = (reportFromServer as
        | {
            meta?: Record<string, unknown>;
            summary?: string;
            metrics?: unknown[];
            chart?: AnalysisReportChart;
            charts?: AnalysisReportChart[];
            blocks?: unknown[];
            tables?: unknown[];
            trust?: { notes: string[]; warnings: string[] };
          }
        | undefined) ?? {
        meta: {
          analysis_key: 'chart_builder',
          title: chartMenuName,
          subtitle:
            kind === 'sankey' ||
            kind === 'bump' ||
            kind === 'stream' ||
            kind === 'sparkline' ||
            kind === 'time_window' ||
            kind === 'venn' ||
            kind === 'palm' ||
            kind === 'parallel' ||
            kind === 'pyramid' ||
            kind === 'mekko' ||
            kind === 'bar_crosstab' ||
            kind === 'bar_race'
              ? `${xHeader} and ${yHeader}`
              : `${yHeader} vs ${xHeader}`,
          generated_at: new Date().toISOString(),
          rows_dataset: rowsDataset,
        },
        summary: `Standalone ${chartMenuName.toLowerCase()} from dataset columns.`,
        metrics: [],
        chart: built,
        charts: [built],
        blocks: [
          { type: 'interpretation', content: `Standalone ${chartMenuName.toLowerCase()}.` },
          { type: 'chart', chart: built },
        ],
        tables: [],
        trust: { notes: [], warnings: [] },
      };
      openAnalysisResultTab({
        op: 'chart_builder',
        envelope: {
          result: { chart_type: kind, x, y },
          report: report as import('@/lib/analysis-report-types').AnalysisReport,
          run_id: runId || undefined,
          provenance,
        },
        parameters: chartBuilderParameters({
          kind,
          x,
          y,
          weightColumn: weightCol === '__none__' ? null : weightCol,
          errorBars,
          labelColumn: label ?? null,
          attributeColumns: attributes,
          filters,
        }),
        sourceDatasetId: datasetId,
        sourceTabName: tabName,
      });
      if (runId) {
        // Flow watches lastRun and opens Report → Outputs (visible from Chat).
        useAnalysisSetupStore.getState().noteRun({
          op: 'chart_builder',
          runId,
          datasetId,
        });
        if (kind === 'sankey') {
          // Keep the drawing in this dialog. Closing here left the catalogue with no chart.
          setPreview(built);
        } else {
          useAnalysisSetupStore.getState().closeDialog();
        }
      } else if (kind === 'palm' || kind === 'parallel' || kind === 'sankey') {
        // Persist missed: keep the chart visible in this dialog on Chat/any page.
        setPreview(built);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the dataset for this chart.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      onOpenChange={open => {
        if (!open) setPreview(null);
      }}
    >
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{preview ? `${chartMenuName} result` : chartMenuName}</DialogTitle>
        </DialogHeader>
        {preview ? (
          <>
            <p className="text-sm text-muted-foreground">
              Chart is ready here
              {kind === 'palm' || kind === 'parallel'
                ? ', and under Report → Outputs when the project saved it'
                : ''}
              .
            </p>
            <div className="chart-builder-preview" data-testid="chart-builder-preview">
              <ReportChart chart={preview} />
            </div>
            <DialogFooter>
              <Button
                type="button"
                onClick={() => {
                  setPreview(null);
                  useAnalysisSetupStore.getState().closeDialog();
                }}
              >
                Done
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              {kind === 'palm'
                ? 'One palm per brand: stem height is the mean of the attributes; each frond is one attribute.'
                : kind === 'parallel'
                  ? 'One polyline per brand across the attribute axes.'
                  : 'Map columns and render in the results panel.'}
            </p>
            <div className="grid gap-3">
              <div>
                <Label>{roles.x}</Label>
                <Select value={defaultX} onValueChange={setXCol}>
                  <SelectTrigger>
                    <SelectValue placeholder="Column" />
                  </SelectTrigger>
                  <SelectContent>
                    {columns.map(c => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.header}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>{roles.y}</Label>
                <Select value={defaultY} onValueChange={setYCol}>
                  <SelectTrigger>
                    <SelectValue placeholder="Column" />
                  </SelectTrigger>
                  <SelectContent>
                    {columns.map(c => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.header}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {needsLabel ? (
                <div>
                  <Label>{roles.label}</Label>
                  <Select
                    value={labelCol || columns[2]?.id || columns[0]?.id}
                    onValueChange={setLabelCol}
                  >
                    <SelectTrigger aria-label={roles.label}>
                      <SelectValue placeholder="Column" />
                    </SelectTrigger>
                    <SelectContent>
                      {columns.map(c => (
                        <SelectItem key={`l-${c.id}`} value={c.id}>
                          {c.header}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : null}
              {needsAttributes ? (
                <div>
                  <Label>{roles.attributes}</Label>
                  <div
                    className="chart-builder-attributes"
                    role="group"
                    aria-label={roles.attributes}
                  >
                    {attributeChoices.map(column => {
                      const checked = attrCols.includes(column.id);
                      return (
                        <label key={`a-${column.id}`} className="chart-builder-attributes__row">
                          <Checkbox
                            checked={checked}
                            onCheckedChange={value => {
                              setAttrCols(prev =>
                                value === true
                                  ? [...prev.filter(id => id !== column.id), column.id]
                                  : prev.filter(id => id !== column.id)
                              );
                            }}
                          />
                          <span>{column.header}</span>
                        </label>
                      );
                    })}
                  </div>
                  <p className="chart-builder-attributes__hint">
                    Choose at least one more attribute. The first attribute above is always
                    included.
                  </p>
                </div>
              ) : null}
              {kind === 'bar' || kind === 'line' ? (
                <div>
                  <Label>Error bars</Label>
                  <Select
                    value={errorBars}
                    onValueChange={value => setErrorBars(value as ErrorBarKind)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">None</SelectItem>
                      <SelectItem value="se">Standard error</SelectItem>
                      <SelectItem value="ci">95% confidence interval</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              ) : null}
              <div>
                <Label>Weight</Label>
                <Select
                  value={weightCol}
                  onValueChange={value => {
                    weightTouchedRef.current = true;
                    setWeightCol(value);
                  }}
                >
                  <SelectTrigger aria-label="Weight">
                    <SelectValue placeholder="No weight" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">No weight</SelectItem>
                    {weightChoices.map(c => (
                      <SelectItem key={`w-${c.id}`} value={c.id}>
                        {c.header}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {error ? (
                <Alert variant="destructive">
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              ) : null}
            </div>
            <DialogFooter>
              <Button onClick={run} disabled={busy || Boolean(datasetId && !metaSettled)}>
                {busy ? 'Creating chart' : 'Create chart'}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
