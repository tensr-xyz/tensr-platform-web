'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ChoiceSelect } from '@/components/ui/select';
import { flowJson } from '@/lib/flow-api';
import { fetchDatasetMetadata, useOptionalQueryClient } from '@/hooks/api/use-project-data';
import { invalidateDatasetColumnReads } from '@/lib/project-query-cache';
import { acceptsWeightColumn, columnKind } from '@/lib/column-kind';
import { isInternalColumn } from '@/lib/flow-columns';
import { efficiencyPercent } from '@/lib/flow-survey';
import { RAKE_COPY } from '@/lib/rake-weights';
import {
  achievedShare,
  buildCalibrateEssBody,
  buildCombineWeightsBody,
  buildFileWeightBody,
  buildFrequencyBody,
  buildPanelBody,
  buildScreenRakeBody,
  buildSpanBody,
  categoryMeanWeight,
  describeUncoveredRows,
  type FileMatchReport,
  fileMatchLines,
  formatEffectiveBase,
  marginFor,
  type NumericTargetRow,
  type OtherWeightMethod,
  type PanelMode,
  PREVIOUS_WEIGHT,
  resolveCode,
  resolveWeightedTotal,
  shareLabel,
  unweightedShare,
  sharesMissHundred,
  targetSum,
  type WeightCode,
  type WeightMargin,
  type WeightedTotalMode,
} from '@/components/flow/weight-targets';
import { Segmented } from '@/components/ui/segmented';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/rest';

type WeightDataset = {
  dataset_id?: string;
  id?: string;
  original_filename?: string;
  n_rows?: number;
};

type FrequencyBody = {
  frequencies?: { value: string; count?: number; percentage: number }[];
  total_count?: number;
};

type RakeDiagnostics = {
  weighting_efficiency?: number;
  kish_ess?: number;
  min_weight?: number;
  max_weight?: number;
  iterations?: number;
  converged?: boolean;
  margins?: WeightMargin[];
  missing_category_warning?: string;
  weight_base_note?: string;
};

type RakePayload = {
  derived_dataset_id?: string;
  dataset_id?: string;
  original_filename?: string;
  diagnostics?: RakeDiagnostics;
};

export type RakePreview = {
  ok?: boolean;
  needs_choice?: boolean;
  message?: string;
  audit?: {
    affected_rows?: number;
    per_variable?: { column: string; missing_rows?: number; untargeted?: Record<string, number> }[];
  };
  /** One line per group raked on its own ("Rake separately within"). */
  groups?: {
    level: string;
    label: string;
    n: number;
    effective_base: number | null;
    efficiency: number | null;
    converged?: boolean;
  }[];
  numeric_cells?: { column: string; label: string; target: number; achieved: number }[];
  cells?: {
    column: string;
    level: string;
    label: string;
    n: number;
    unweighted_pct: number;
    weighted_pct: number;
    target_pct: number;
    mean_weight: number | null;
  }[];
  efficiency?: number;
  effective_base?: number;
  min_weight?: number;
  max_weight?: number;
  iterations?: number;
  converged?: boolean;
  warning?: string;
  weight_base_note?: string;
};

export type MissingChoice = '' | 'keep_unweighted' | 'missing_target' | 'exclude';

/** The name the saved weight column gets; the same rule as the API's rake_output_column. */
export function rakeOutputColumn(names: string[]): string {
  const taken = new Set(names.map(name => name.toLowerCase()));
  if (!taken.has('weight')) return 'weight';
  if (!taken.has('rake_weight')) return 'rake_weight';
  let suffix = 2;
  while (taken.has(`weight_${suffix}`)) suffix += 1;
  return `weight_${suffix}`;
}

/** Columns a target can use: no ids, no weights, no system columns. */
export function targetColumns(
  columns: {
    name: string;
    label?: string;
    role?: string | null;
    column_kind?: string | null;
    producing_operation?: string | null;
  }[],
  weightColumns: string[]
): { name: string; label?: string }[] {
  const weights = new Set(weightColumns);
  return columns.filter(
    column =>
      !isInternalColumn(column.name, column) &&
      columnKind(column) !== 'id' &&
      !weights.has(column.name) &&
      !acceptsWeightColumn(column)
  );
}

export type WeightColumn = {
  name: string;
  label?: string;
  type?: string;
  measure?: string;
  role?: string | null;
  column_kind?: string | null;
  producing_operation?: string | null;
  n_unique?: number | null;
  /** How many answer labels the column carries. */
  label_count?: number;
  multi_response?: boolean;
};

/** Most groups "Rake separately within" will offer. More than this is not a wave, region or segment. */
export const RAKE_GROUP_MAX = 30;

/**
 * Columns that make sense as groups to rake within: a few categories each.
 * Leaves out ids, system fields, weights, open ends, free numbers and anything
 * with so many different answers that every group would be tiny.
 */
export function groupingColumns(
  columns: WeightColumn[],
  weightColumns: string[],
  nRows?: number | null
): WeightColumn[] {
  const rows = Number(nRows);
  return targetColumns(columns, weightColumns).filter(raw => {
    const column = raw as WeightColumn;
    if (columnKind(column) === 'id' || columnKind(column) === 'weight') return false;
    if (column.multi_response) return false;
    const type = String(column.type || '').toLowerCase();
    if (type === 'text') return false;
    const labelled = Number(column.label_count || 0);
    const unique = Number(column.n_unique);
    const knownUnique = Number.isFinite(unique) && unique > 0;
    const groups = knownUnique ? unique : labelled;
    if (labelled > RAKE_GROUP_MAX) return false;
    if (knownUnique) {
      if (unique < 2 || unique > RAKE_GROUP_MAX) return false;
      if (Number.isFinite(rows) && rows >= 20 && unique >= rows / 2) return false;
    }
    // A free number (age in years, spend) is not a group unless its answers are labelled.
    const measure = String(column.measure || '').toLowerCase();
    if ((type === 'numeric' || measure === 'scale') && labelled === 0) return false;
    return groups > 0 || type === 'string' || type === 'categorical' || labelled > 0;
  });
}

/** The preview cell for a code, matching "1" and "1.0". */
export function previewCell(preview: RakePreview | null, column: string, code: string) {
  const key = code.trim().replace(/\.0$/, '');
  return (preview?.cells || []).find(
    cell => cell.column === column && cell.level.trim().replace(/\.0$/, '') === key
  );
}

type WeightGroup = {
  column: string;
  total: number;
  codes: WeightCode[];
};

type WeightTab = 'targets' | 'limits' | 'combine' | 'other';

type TargetUnit = 'percent' | 'counts';

const OTHER_METHOD_COPY: Record<OtherWeightMethod, string> = {
  ess: 'Tighten a weight so its effective base matches the sample, so tables are not over-confident.',
  frequency: 'Each row stands for the number of cases in a count column. Counts are used as given.',
  panel: 'Count each person once when they answered in several waves.',
  span: 'Weight only part of the file, such as some categories or a range. The rest stays out of the weighting.',
  file: 'Each case takes the weight of the case with the same ID in another file. The other file is not changed.',
};

type ConstructedWeightPayload = {
  dataset_id?: string;
  derived_dataset_id?: string;
  original_filename?: string;
  parent_dataset_id?: string;
  weight_summary?: {
    efficiency?: number;
    effective_base?: number;
    min?: number;
    max?: number;
  };
};

/** When a weight save times out after the version committed, find that child on Sources. */
export async function recoverSavedWeightVersion(
  parentId: string,
  listVersions: () => Promise<
    Array<{
      dataset_id?: string;
      id?: string;
      parent_dataset_id?: string | null;
      original_filename?: string;
      updated_at?: string | null;
      created_at?: string | null;
    }>
  >
): Promise<ConstructedWeightPayload | null> {
  const parent = String(parentId || '').trim();
  if (!parent) return null;
  const rows = await listVersions();
  const children = rows
    .filter(row => String(row.parent_dataset_id || '') === parent)
    .sort((left, right) =>
      String(right.updated_at || right.created_at || '').localeCompare(
        String(left.updated_at || left.created_at || '')
      )
    );
  const newest = children[0];
  if (!newest) return null;
  const id = String(newest.dataset_id || newest.id || '');
  if (!id) return null;
  return {
    dataset_id: id,
    derived_dataset_id: id,
    original_filename: newest.original_filename,
    parent_dataset_id: parent,
  };
}

function rowId(row: WeightDataset): string {
  return row.dataset_id || row.id || '';
}

function columnLabel(columns: { name: string; label?: string }[], name: string): string {
  const column = columns.find(item => item.name === name);
  return column?.label && column.label !== name ? column.label : name;
}

export function WeightPanel({
  datasetId,
  datasets,
  onClose,
  onAdopted,
  rerake = false,
}: {
  datasetId?: string;
  datasets: WeightDataset[];
  onClose: () => void;
  onAdopted?: (datasetId: string) => void;
  /** Prefill the same targets from the file's weight record and focus on saving a new version. */
  rerake?: boolean;
}) {
  const queryClient = useOptionalQueryClient();
  const [columns, setColumns] = useState<WeightColumn[]>([]);
  const [labels, setLabels] = useState<Record<string, Record<string, string>>>({});
  const [weightColumns, setWeightColumns] = useState<string[]>([]);
  const [preview, setPreview] = useState<RakePreview | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [handling, setHandling] = useState<MissingChoice>('');
  const [missingPct, setMissingPct] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState<{ id: string; name: string } | null>(null);
  const [groups, setGroups] = useState<WeightGroup[]>([]);
  const [percents, setPercents] = useState<Record<string, Record<string, string>>>({});
  const [addColumn, setAddColumn] = useState('');
  const [sourceDataset, setSourceDataset] = useState('');
  const [cap, setCap] = useState('');
  const [floor, setFloor] = useState('');
  const [startFrom, setStartFrom] = useState('');
  const [tab, setTab] = useState<WeightTab>('targets');
  const [totalMode, setTotalMode] = useState<WeightedTotalMode>('sample');
  const [customTotal, setCustomTotal] = useState('');
  const [combineColumns, setCombineColumns] = useState<string[]>([]);
  const [combineRescale, setCombineRescale] = useState(true);
  const [diagnostics, setDiagnostics] = useState<RakeDiagnostics | null>(null);
  const [savedName, setSavedName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const [targetUnit, setTargetUnit] = useState<TargetUnit>('percent');
  const [forceTo100, setForceTo100] = useState(false);
  const [numericRows, setNumericRows] = useState<NumericTargetRow[]>([]);
  const [recomputeBy, setRecomputeByState] = useState('');
  const [perGroup, setPerGroup] = useState(false);
  const [groupLevels, setGroupLevels] = useState<string[]>([]);
  const [activeGroup, setActiveGroup] = useState('');
  const [groupPercents, setGroupPercents] = useState<
    Record<string, Record<string, Record<string, string>>>
  >({});
  const [otherMethod, setOtherMethod] = useState<OtherWeightMethod>('panel');
  const [essStratum, setEssStratum] = useState('');
  const [essDesign, setEssDesign] = useState('');
  const [freqColumn, setFreqColumn] = useState('');
  const [freqRound, setFreqRound] = useState(false);
  const [panelRespondent, setPanelRespondent] = useState('');
  const [panelStart, setPanelStart] = useState('');
  const [panelMode, setPanelMode] = useState<PanelMode>('per_respondent');
  const [panelTotal, setPanelTotal] = useState('');
  const [spanColumn, setSpanColumn] = useState('');
  const [spanKind, setSpanKind] = useState<'levels' | 'range'>('levels');
  const [spanLevels, setSpanLevels] = useState<string[]>([]);
  const [spanChoices, setSpanChoices] = useState<string[]>([]);
  const [spanMin, setSpanMin] = useState('');
  const [spanMax, setSpanMax] = useState('');
  const [spanStart, setSpanStart] = useState('');
  const [spanOutside, setSpanOutside] = useState<'neutral' | 'exclude'>('neutral');
  const [fileOther, setFileOther] = useState('');
  const [fileColumns, setFileColumns] = useState<{ name: string; label?: string }[]>([]);
  const [fileWeight, setFileWeight] = useState('');
  const [fileHereKey, setFileHereKey] = useState('');
  const [fileOtherKey, setFileOtherKey] = useState('');
  const [fileUnmatched, setFileUnmatched] = useState<'exclude' | 'neutral'>('exclude');
  const [fileTotal, setFileTotal] = useState('');
  const [fileCheck, setFileCheck] = useState<FileMatchReport | null>(null);
  const [fileCheckError, setFileCheckError] = useState('');

  // One message about where the weights start. The API's note wins once a preview ran.
  const startNote =
    preview?.weight_base_note ||
    diagnostics?.weight_base_note ||
    (startFrom
      ? 'Starts from the weight you chose; your existing weight stays as it is.'
      : 'Starts from equal weights; your existing weight stays as it is.');
  const outputColumn = rakeOutputColumn(columns.map(column => column.name));
  const openFile = datasets.find(row => rowId(row) === datasetId);
  const lead = [
    openFile?.original_filename,
    openFile?.n_rows ? `${openFile.n_rows.toLocaleString('en-GB')} rows` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  const loadColumn = (column: string, fileId: string) =>
    flowJson<FrequencyBody>(`/datasets/${fileId}/explore/column_frequencies`, {
      method: 'POST',
      body: JSON.stringify({ column }),
    });

  useEffect(() => {
    if (!datasetId) return;
    // Through the shared cache: opening the panel costs no request while the file's columns are fresh.
    void fetchDatasetMetadata<{
      columns?: {
        name?: string;
        label?: string;
        type?: string;
        measure?: string;
        role?: string | null;
        column_kind?: string | null;
        producing_operation?: string | null;
        n_unique?: number | null;
        multi_response?: boolean;
        value_labels?: Record<string, string> | null;
      }[];
      weight_columns?: string[];
      active_weight_column?: string | null;
      weight_vector?: {
        needs_refresh?: boolean;
        diagnostics?: { targets?: Record<string, Record<string, number>> };
      } | null;
    }>(queryClient, datasetId)
      .then(async meta => {
        const listed = (meta.columns || []).filter(column => column.name);
        setColumns(
          listed.map(column => ({
            name: column.name || '',
            label: column.label || '',
            type: column.type,
            measure: column.measure,
            role: column.role,
            column_kind: column.column_kind,
            producing_operation: column.producing_operation,
            n_unique: column.n_unique,
            multi_response: column.multi_response,
            label_count: Object.keys(column.value_labels || {}).length,
          }))
        );
        setLabels(
          Object.fromEntries(listed.map(column => [column.name || '', column.value_labels || {}]))
        );
        setWeightColumns(
          [...(meta.weight_columns || []), meta.active_weight_column || ''].filter(
            (name, index, all) => Boolean(name) && name !== '_weight' && all.indexOf(name) === index
          )
        );
        const refresh = Boolean(meta.weight_vector?.needs_refresh);
        setNeedsRefresh(refresh);
        const stored = meta.weight_vector?.diagnostics?.targets;
        if (!(rerake || refresh) || !stored || !Object.keys(stored).length) return;
        const loaded = await Promise.all(
          Object.entries(stored).map(async ([column, levels]) => {
            const body = await loadColumn(column, datasetId);
            const codes = (body.frequencies || []).map(row => ({
              code: String(row.value),
              count: Number(row.count || 0),
              percentage: Number(row.percentage || 0),
            }));
            const total = Number(
              body.total_count || codes.reduce((sum, row) => sum + row.count, 0)
            );
            const targetSum = Object.values(levels).reduce((sum, value) => sum + Number(value), 0);
            const columnPercents = Object.fromEntries(
              Object.entries(levels).map(([level, value]) => [
                resolveCode(
                  codes.map(row => row.code),
                  level
                ),
                String(Math.round((Number(value) / (targetSum || 1)) * 1000) / 10),
              ])
            );
            return { column, total, codes, columnPercents };
          })
        );
        setGroups(
          loaded.map(item => ({ column: item.column, total: item.total, codes: item.codes }))
        );
        setPercents(Object.fromEntries(loaded.map(item => [item.column, item.columnPercents])));
      })
      .catch(() => setColumns([]));
  }, [datasetId, rerake]);

  const addTarget = () => {
    if (!datasetId || !addColumn || groups.some(group => group.column === addColumn)) return;
    const column = addColumn;
    setError('');
    void loadColumn(column, datasetId)
      .then(body => {
        const codes = (body.frequencies || []).map(row => ({
          code: String(row.value),
          count: Number(row.count || 0),
          percentage: Number(row.percentage || 0),
        }));
        const total = Number(body.total_count || codes.reduce((sum, row) => sum + row.count, 0));
        setGroups(current => [...current, { column, total, codes }]);
        setPercents(current => ({ ...current, [column]: {} }));
        setAddColumn('');
      })
      .catch(err => setError(err instanceof Error ? err.message : 'Could not read that column'));
  };

  const setRecomputeBy = (column: string) => {
    setRecomputeByState(column);
    setPerGroup(false);
    setActiveGroup('');
    setGroupPercents({});
    setGroupLevels([]);
    if (!column || !datasetId) return;
    void loadColumn(column, datasetId)
      .then(body => setGroupLevels((body.frequencies || []).map(row => String(row.value))))
      .catch(() => setGroupLevels([]));
  };

  const editingGroup = perGroup && recomputeBy && activeGroup ? activeGroup : '';
  const percentFor = (column: string, code: string) =>
    editingGroup
      ? (groupPercents[editingGroup]?.[column]?.[code] ?? '')
      : percents[column]?.[code] || '';

  const setPercent = (column: string, code: string, percent: string) => {
    if (editingGroup) {
      setGroupPercents(current => ({
        ...current,
        [editingGroup]: {
          ...current[editingGroup],
          [column]: { ...current[editingGroup]?.[column], [code]: percent },
        },
      }));
      return;
    }
    setPercents(current => ({
      ...current,
      [column]: { ...current[column], [code]: percent },
    }));
  };

  const loadTargets = () => {
    if (!sourceDataset || !groups.length) return;
    setError('');
    void Promise.all(
      groups.map(group => loadColumn(group.column, sourceDataset).then(body => ({ group, body })))
    )
      .then(loaded => {
        setPercents(current => {
          const next = { ...current };
          for (const item of loaded) {
            const columnPercents = { ...next[item.group.column] };
            const known = item.group.codes.map(row => row.code);
            for (const frequency of item.body.frequencies || []) {
              columnPercents[resolveCode(known, String(frequency.value))] = String(
                Math.round(Number(frequency.percentage) * 1000) / 10
              );
            }
            next[item.group.column] = columnPercents;
          }
          return next;
        });
      })
      .catch(err => setError(err instanceof Error ? err.message : 'Could not load targets'));
  };

  const weightedTotal = resolveWeightedTotal(totalMode, customTotal);

  const requestBody = (previewOnly: boolean) =>
    buildScreenRakeBody(
      groups.map(group => ({
        column: group.column,
        codes: group.codes.map(code => ({
          code: code.code,
          percent: percents[group.column]?.[code.code] || '',
        })),
      })),
      {
        missingHandling: handling,
        missingTargets: missingPct,
        floor,
        cap,
        startFrom,
        weightedTotal,
        targetsAreCounts: targetUnit === 'counts',
        forceTo100,
        numericTargets: numericRows,
        recomputeBy,
        groupTargets: perGroup ? groupPercents : undefined,
        preview: previewOnly,
      }
    );

  const previewKey = JSON.stringify([
    percents,
    groups.map(group => group.column),
    floor,
    cap,
    startFrom,
    weightedTotal,
    handling,
    missingPct,
    targetUnit,
    forceTo100,
    numericRows,
    recomputeBy,
    perGroup,
    groupPercents,
  ]);
  useEffect(() => {
    if (!datasetId || saved) return;
    const body = requestBody(true);
    if (!body) {
      setPreview(null);
      return;
    }
    let cancelled = false;
    setPreviewing(true);
    const handle = window.setTimeout(() => {
      void flowJson<RakePreview>(`/datasets/${datasetId}/weights/rake`, {
        method: 'POST',
        body: JSON.stringify(body),
      })
        .then(next => {
          if (!cancelled) setPreview(next);
        })
        .catch(err => {
          if (!cancelled)
            setPreview({ ok: false, message: err instanceof Error ? err.message : '' });
        })
        .finally(() => {
          if (!cancelled) setPreviewing(false);
        });
    }, 450);
    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
    // The key holds every input of the request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datasetId, previewKey, saved]);

  const needsChoice = Boolean(preview?.needs_choice) && !handling;

  const markSaved = (payload: ConstructedWeightPayload) => {
    const name = payload.original_filename || 'the new file';
    setSavedName(name);
    const nextId = String(payload.derived_dataset_id || payload.dataset_id || '');
    if (nextId) setSaved({ id: nextId, name });
    // A new weight changes the file's weight list and its refresh flag: the next read is fresh.
    for (const id of new Set([datasetId, nextId].filter(Boolean))) {
      void invalidateDatasetColumnReads(queryClient, String(id));
    }
  };

  const listProjectVersions = () =>
    flowJson<
      Array<{
        dataset_id?: string;
        id?: string;
        parent_dataset_id?: string | null;
        original_filename?: string;
        updated_at?: string | null;
        created_at?: string | null;
      }>
    >('/datasets?include=versions');

  const saveRake = () => {
    if (!datasetId) return;
    if (totalMode !== 'sample' && weightedTotal == null) {
      setError('Enter a positive weighted total, or choose Same as sample.');
      return;
    }
    const body = requestBody(false);
    if (!body) {
      setError('Add a category target or a numeric target first.');
      return;
    }
    if (needsChoice) {
      setError('Choose what happens to rows with no target category first.');
      return;
    }
    setBusy(true);
    setError('');
    void flowJson<RakePayload>(`/datasets/${datasetId}/weights/rake`, {
      method: 'POST',
      body: JSON.stringify(body),
    })
      .then(payload => {
        setDiagnostics(payload.diagnostics || null);
        markSaved(payload);
      })
      .catch(async err => {
        // Gateway timeout after the version committed: treat the landed child as success.
        const recovered = await recoverSavedWeightVersion(datasetId, listProjectVersions).catch(
          () => null
        );
        if (recovered) {
          markSaved(recovered);
          return;
        }
        setError(err instanceof Error ? err.message : 'Raking did not finish');
      })
      .finally(() => setBusy(false));
  };

  const saveCombine = () => {
    if (!datasetId) return;
    const total =
      combineRescale && totalMode !== 'sample'
        ? weightedTotal
        : combineRescale && totalMode === 'sample' && openFile?.n_rows
          ? openFile.n_rows
          : undefined;
    if (combineRescale && totalMode !== 'sample' && total == null) {
      setError('Enter a positive weighted total on Limits & total, or turn off re-scale.');
      return;
    }
    const body = buildCombineWeightsBody(combineColumns, { total });
    if (!body) {
      setError('Pick at least two weight columns to multiply.');
      return;
    }
    setBusy(true);
    setError('');
    void flowJson<ConstructedWeightPayload>(`/datasets/${datasetId}/weights/combine`, {
      method: 'POST',
      body: JSON.stringify(body),
    })
      .then(markSaved)
      .catch(async err => {
        const recovered = await recoverSavedWeightVersion(datasetId, listProjectVersions).catch(
          () => null
        );
        if (recovered) {
          markSaved(recovered);
          return;
        }
        setError(err instanceof Error ? err.message : 'Could not combine those weights');
      })
      .finally(() => setBusy(false));
  };

  const fileChoices = {
    otherId: fileOther,
    weightColumn: fileWeight,
    keys: [{ here: fileHereKey, other: fileOtherKey }],
    unmatched: fileUnmatched,
    total: fileTotal,
  };
  const fileBody = buildFileWeightBody(fileChoices);
  const fileKey = fileBody ? JSON.stringify(fileBody) : '';

  // The other file's columns, for its key and its weight.
  useEffect(() => {
    setFileColumns([]);
    setFileWeight('');
    setFileOtherKey('');
    setFileCheck(null);
    setFileCheckError('');
    if (!fileOther) return;
    let cancelled = false;
    void fetchDatasetMetadata<{ columns?: { name?: string; label?: string }[] }>(
      queryClient,
      fileOther
    )
      .then(meta => {
        if (cancelled) return;
        setFileColumns(
          (meta.columns || [])
            .filter(column => column.name && !isInternalColumn(column.name, column))
            .map(column => ({ name: column.name || '', label: column.label || '' }))
        );
      })
      .catch(() => {
        if (!cancelled) setFileCheckError('Could not read that file.');
      });
    return () => {
      cancelled = true;
    };
  }, [fileOther]);

  // The match check: how many cases find a partner, before anything is saved.
  useEffect(() => {
    if (!datasetId || saved || otherMethod !== 'file' || tab !== 'other' || !fileKey) {
      setFileCheck(null);
      setFileCheckError('');
      return;
    }
    let cancelled = false;
    const handle = window.setTimeout(() => {
      void flowJson<FileMatchReport>(`/datasets/${datasetId}/weights/from-file`, {
        method: 'POST',
        body: JSON.stringify({ ...JSON.parse(fileKey), preview: true }),
      })
        .then(report => {
          if (cancelled) return;
          setFileCheck(report);
          setFileCheckError('');
        })
        .catch(err => {
          if (cancelled) return;
          setFileCheck(null);
          setFileCheckError(err instanceof Error ? err.message : 'Could not check the match');
        });
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [datasetId, saved, otherMethod, tab, fileKey]);

  const otherRequest = (): { path: string; body: Record<string, unknown> } | null => {
    if (otherMethod === 'ess') {
      return {
        path: 'calibrate-ess',
        body: buildCalibrateEssBody({ stratum: essStratum, designWeight: essDesign }),
      };
    }
    if (otherMethod === 'frequency') {
      const body = buildFrequencyBody({ column: freqColumn, roundCounts: freqRound });
      return body ? { path: 'frequency', body } : null;
    }
    if (otherMethod === 'panel') {
      const body = buildPanelBody({
        respondent: panelRespondent,
        weightColumn: panelStart,
        mode: panelMode,
        total: panelTotal,
      });
      return body ? { path: 'panel', body } : null;
    }
    if (otherMethod === 'file') {
      const body = buildFileWeightBody(fileChoices);
      return body ? { path: 'from-file', body } : null;
    }
    const body = buildSpanBody({
      column: spanColumn,
      levels: spanKind === 'levels' ? spanLevels : [],
      minimum: spanKind === 'range' ? spanMin : '',
      maximum: spanKind === 'range' ? spanMax : '',
      weightColumn: spanStart,
      outside: spanOutside,
    });
    return body ? { path: 'span', body } : null;
  };
  const otherReady =
    otherRequest() != null && (otherMethod !== 'file' || Boolean(fileCheck?.matched));

  const saveOther = () => {
    if (!datasetId) return;
    const request = otherRequest();
    if (!request) {
      setError('Fill in the choices for this method first.');
      return;
    }
    setBusy(true);
    setError('');
    void flowJson<ConstructedWeightPayload>(`/datasets/${datasetId}/weights/${request.path}`, {
      method: 'POST',
      body: JSON.stringify(request.body),
    })
      .then(markSaved)
      .catch(async err => {
        const recovered = await recoverSavedWeightVersion(datasetId, listProjectVersions).catch(
          () => null
        );
        if (recovered) {
          markSaved(recovered);
          return;
        }
        setError(err instanceof Error ? err.message : 'Could not build that weight');
      })
      .finally(() => setBusy(false));
  };

  const save = () => {
    if (tab === 'combine') saveCombine();
    else if (tab === 'other') saveOther();
    else saveRake();
  };

  const allColumns = columns.filter(column => !isInternalColumn(column.name, column));
  const columnOptions = (blank: string) => [
    { value: '', label: blank },
    ...allColumns.map(column => ({ value: column.name, label: columnLabel(columns, column.name) })),
  ];
  const weightOptions = (blank: string) => [
    { value: '', label: blank },
    ...weightColumns.map(name => ({ value: name, label: columnLabel(columns, name) })),
  ];

  const chooseSpanColumn = (column: string) => {
    setSpanColumn(column);
    setSpanLevels([]);
    setSpanChoices([]);
    if (!column || !datasetId) return;
    void loadColumn(column, datasetId)
      .then(body => setSpanChoices((body.frequencies || []).map(row => String(row.value))))
      .catch(() => setSpanChoices([]));
  };
  const levelLabel = (column: string, code: string) =>
    labels[column]?.[code] || labels[column]?.[code.replace(/\.0$/, '')] || code;

  const setNumericRow = (index: number, patch: Partial<NumericTargetRow>) =>
    setNumericRows(current => current.map((row, i) => (i === index ? { ...row, ...patch } : row)));

  const sampleLabel = openFile?.n_rows
    ? `Same as sample (${openFile.n_rows.toLocaleString('en-GB')})`
    : 'Same as sample';

  const toggleCombineColumn = (name: string) => {
    setCombineColumns(current =>
      current.includes(name) ? current.filter(item => item !== name) : [...current, name]
    );
  };

  return (
    <Dialog
      open
      onOpenChange={open => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="weight-dialog">
        <div className="weight-top">
          <DialogHeader>
            {lead ? <p className="weight-lead">{lead}</p> : null}
            <DialogTitle className="weight-title">Weight this file</DialogTitle>
            <DialogDescription className="weight-copy">{RAKE_COPY}</DialogDescription>
          </DialogHeader>
          <div className="weight-versions-head">
            <span>Weight variable · {outputColumn}</span>
            <span>{startNote}</span>
          </div>
          {needsRefresh || rerake ? (
            <p className="flow-banner warn weight-refresh" role="status">
              Made before a weighting fix · re-run. The same targets are filled in below — save to
              switch to the new weighted file.
            </p>
          ) : null}
        </div>
        <Tabs
          value={tab}
          onValueChange={value => setTab(value as WeightTab)}
          className="weight-tabs"
        >
          <TabsList className="weight-tablist">
            <TabsTrigger value="targets" isClosable={false} className="weight-tab">
              Targets (rake)
            </TabsTrigger>
            <TabsTrigger value="limits" isClosable={false} className="weight-tab">
              Limits &amp; total
            </TabsTrigger>
            <TabsTrigger value="combine" isClosable={false} className="weight-tab">
              Combine weights
            </TabsTrigger>
            <TabsTrigger value="other" isClosable={false} className="weight-tab">
              Other weights
            </TabsTrigger>
          </TabsList>
          <TabsContent value="targets" className="weight-tab-panel">
            <div className="weight-options">
              <span>Targets are</span>
              <Segmented
                className="weight-pills"
                aria-label="Targets are"
                value={targetUnit}
                onValueChange={setTargetUnit}
                options={[
                  { value: 'percent', label: 'Percentages' },
                  { value: 'counts', label: 'Counts of people' },
                ]}
              />
              <span className="weight-muted">
                {targetUnit === 'counts'
                  ? 'Counts weight the file up to a population.'
                  : 'Shares of the answering sample.'}
              </span>
            </div>
            <div className="weight-table">
              <div className="weight-row weight-head-row">
                <span>Variable · code</span>
                <span>Unweighted</span>
                <span>Target</span>
                <span>Weighted</span>
                <span>Weight</span>
              </div>
              {groups.length === 0 ? (
                <p className="weight-empty">Add a target variable below to set its shares.</p>
              ) : null}
              {groups.map(group => {
                const answered = group.codes.reduce((sum, row) => sum + row.count, 0);
                return (
                  <section key={group.column} className="weight-group">
                    <h3>{columnLabel(columns, group.column)}</h3>
                    {targetUnit === 'percent' &&
                    sharesMissHundred(
                      targetSum(
                        group.codes.map(code => ({
                          code: code.code,
                          percent: percentFor(group.column, code.code),
                        }))
                      )
                    ) &&
                    !forceTo100 ? (
                      <p className="weight-hint" role="status">
                        These add up to{' '}
                        {Math.round(
                          (targetSum(
                            group.codes.map(code => ({
                              code: code.code,
                              percent: percentFor(group.column, code.code),
                            }))
                          ) || 0) * 10
                        ) / 10}
                        %. Tick &quot;Make each variable add up to 100%&quot; to scale them.
                      </p>
                    ) : null}
                    {group.codes.map(code => {
                      const cell = editingGroup
                        ? undefined
                        : previewCell(preview, group.column, code.code);
                      const margin =
                        cell || editingGroup
                          ? undefined
                          : marginFor(diagnostics?.margins, group.column, code.code);
                      const mean =
                        cell && cell.mean_weight != null
                          ? cell.mean_weight.toFixed(2)
                          : margin
                            ? categoryMeanWeight(margin.achieved, code.count)
                            : '';
                      const label =
                        labels[group.column]?.[code.code] ||
                        labels[group.column]?.[code.code.replace(/\.0$/, '')];
                      const capped = mean && Number(cap) > 0 && Number(mean) >= Number(cap);
                      const floored = mean && Number(floor) > 0 && Number(mean) <= Number(floor);
                      return (
                        <div
                          key={code.code}
                          className="weight-row"
                          data-capped={capped ? 'true' : 'false'}
                          data-floored={floored ? 'true' : 'false'}
                        >
                          <span>
                            {label ? (
                              <>
                                {label} <span className="weight-code">{code.code}</span>
                              </>
                            ) : (
                              code.code
                            )}
                            {capped ? ` · capped at ${cap}` : ''}
                            {floored ? ` · floored at ${floor}` : ''}
                          </span>
                          <span className="weight-muted">
                            {shareLabel(unweightedShare(code.count, answered))}
                          </span>
                          <span className="weight-target">
                            <Input
                              aria-label={`Target percent ${group.column} ${code.code}`}
                              value={percentFor(group.column, code.code)}
                              placeholder={
                                editingGroup ? percents[group.column]?.[code.code] || '' : undefined
                              }
                              onChange={event =>
                                setPercent(group.column, code.code, event.target.value)
                              }
                            />
                            {targetUnit === 'percent' ? '%' : ''}
                          </span>
                          <span>
                            {cell
                              ? `${cell.weighted_pct.toFixed(1)}%`
                              : margin
                                ? achievedShare(margin.achieved, group.total)
                                : '—'}
                          </span>
                          <span>{mean || '—'}</span>
                        </div>
                      );
                    })}
                  </section>
                );
              })}
            </div>
            <section className="weight-limits-block weight-numeric">
              <h3>Numeric targets</h3>
              <p>Weighted total of a numeric variable, for example spend or household size.</p>
              {numericRows.map((row, index) => {
                const cell = (preview?.numeric_cells || []).find(
                  item => item.column === row.column
                );
                return (
                  <div key={`${row.column}-${index}`} className="weight-numeric-row">
                    <ChoiceSelect
                      className="weight-link"
                      aria-label={`Numeric target variable ${index + 1}`}
                      value={row.column}
                      onValueChange={value => setNumericRow(index, { column: value })}
                      options={[
                        { value: '', label: 'Choose a variable' },
                        ...targetColumns(columns, weightColumns).map(column => ({
                          value: column.name,
                          label: columnLabel(columns, column.name),
                        })),
                      ]}
                    />
                    <Input
                      aria-label={`Numeric target total ${index + 1}`}
                      value={row.target}
                      placeholder="weighted total"
                      onChange={event => setNumericRow(index, { target: event.target.value })}
                    />
                    {cell ? (
                      <span className="weight-muted">
                        gives {Math.round(cell.achieved).toLocaleString('en-GB')}
                      </span>
                    ) : null}
                    <Button
                      className="weight-text"
                      type="button"
                      onClick={() =>
                        setNumericRows(current => current.filter((_, i) => i !== index))
                      }
                    >
                      Remove
                    </Button>
                  </div>
                );
              })}
              <Button
                className="weight-text"
                type="button"
                onClick={() => setNumericRows(current => [...current, { column: '', target: '' }])}
              >
                + Add numeric target
              </Button>
            </section>
            <div className="weight-options">
              {targetUnit === 'percent' ? (
                <Button
                  type="button"
                  className="flow-btn"
                  data-active={forceTo100 || undefined}
                  aria-pressed={forceTo100}
                  onClick={() => setForceTo100(current => !current)}
                >
                  Make each variable add up to 100%
                </Button>
              ) : null}
              <span>Rake separately within</span>
              <ChoiceSelect
                className="weight-link"
                aria-label="Rake separately within"
                value={recomputeBy}
                onValueChange={setRecomputeBy}
                options={[
                  { value: '', label: 'The whole file' },
                  ...groupingColumns(columns, weightColumns, openFile?.n_rows).map(column => ({
                    value: column.name,
                    label: columnLabel(columns, column.name),
                  })),
                ]}
              />
              {recomputeBy ? (
                <Segmented
                  className="weight-pills"
                  aria-label="Targets in each group"
                  value={perGroup ? 'different' : 'same'}
                  onValueChange={value => {
                    setPerGroup(value === 'different');
                    setActiveGroup('');
                  }}
                  options={[
                    { value: 'same', label: 'Same targets in every group' },
                    { value: 'different', label: 'Different targets per group' },
                  ]}
                />
              ) : null}
            </div>
            {recomputeBy && perGroup ? (
              <div className="weight-options">
                <span>Editing targets for</span>
                <Segmented
                  className="weight-pills"
                  aria-label="Group to edit"
                  value={activeGroup}
                  onValueChange={setActiveGroup}
                  options={[
                    { value: '', label: 'All other groups' },
                    ...groupLevels.map(level => ({
                      value: level,
                      label: levelLabel(recomputeBy, level),
                    })),
                  ]}
                />
                <span className="weight-muted">
                  {activeGroup
                    ? `These targets apply to ${levelLabel(recomputeBy, activeGroup)} only. Leave a box empty to use the targets for all other groups.`
                    : 'Groups you leave alone use these targets.'}
                </span>
              </div>
            ) : null}
          </TabsContent>
          <TabsContent value="limits" className="weight-tab-panel">
            <div className="weight-limits">
              <section className="weight-limits-block">
                <h3>Keep weights in a sensible range</h3>
                <p>
                  Very large or tiny weights make results unstable. Values outside the range are
                  trimmed and the rest re-scaled so targets still hold.
                </p>
                <div className="weight-limits-row">
                  <label className="weight-cap">
                    Floor
                    <Input
                      aria-label="Weight floor"
                      value={floor}
                      placeholder="none"
                      onChange={event => setFloor(event.target.value)}
                    />
                  </label>
                  <label className="weight-cap">
                    Cap
                    <Input
                      aria-label="Weight cap"
                      value={cap}
                      placeholder="none"
                      onChange={event => setCap(event.target.value)}
                    />
                  </label>
                </div>
              </section>
              <section className="weight-limits-block">
                <h3>Weighted total</h3>
                <Segmented
                  className="weight-pills"
                  aria-label="Weighted total"
                  value={totalMode}
                  onValueChange={setTotalMode}
                  options={[
                    { value: 'sample', label: sampleLabel },
                    { value: 'people', label: 'Population (people)' },
                    { value: 'thousands', label: 'Population (000s)' },
                    { value: 'custom', label: 'Custom' },
                  ]}
                />
                {totalMode !== 'sample' ? (
                  <label className="weight-cap weight-total-input">
                    {totalMode === 'thousands' ? 'Population (000s)' : 'Total'}
                    <Input
                      aria-label="Weighted total value"
                      value={customTotal}
                      placeholder={totalMode === 'thousands' ? 'e.g. 45.2' : 'e.g. 45200'}
                      onChange={event => setCustomTotal(event.target.value)}
                    />
                  </label>
                ) : null}
                <p>Population totals turn on &quot;people&quot; figures in tables.</p>
              </section>
              <section className="weight-limits-block">
                <h3>Start from</h3>
                <ChoiceSelect
                  className="weight-link weight-start-select"
                  aria-label="Start from weight"
                  value={startFrom}
                  onValueChange={setStartFrom}
                  options={[
                    { value: '', label: 'No weight' },
                    { value: PREVIOUS_WEIGHT, label: 'Previous weight' },
                    ...weightColumns.map(name => ({
                      value: name,
                      label: `Design weight · ${columnLabel(columns, name)}`,
                    })),
                  ]}
                />
                <p>Raking adjusts the design weight instead of replacing it.</p>
              </section>
            </div>
          </TabsContent>
          <TabsContent value="combine" className="weight-tab-panel">
            <div className="weight-combine">
              <h3>Multiply weight columns</h3>
              <p>
                Combines existing weights into one (for example a design weight and a non-response
                weight), then optionally re-scales to the total on Limits &amp; total.
              </p>
              {weightColumns.length < 2 ? (
                <p className="weight-empty">
                  This file needs at least two weight columns before they can be combined.
                </p>
              ) : (
                <div
                  className="weight-combine-row"
                  role="group"
                  aria-label="Weight columns to multiply"
                >
                  {weightColumns.map((name, index) => (
                    <span key={name} className="weight-combine-factor">
                      {index > 0 ? <span className="weight-combine-times">×</span> : null}
                      <Button
                        type="button"
                        className="flow-btn"
                        data-active={combineColumns.includes(name) || undefined}
                        aria-pressed={combineColumns.includes(name)}
                        onClick={() => toggleCombineColumn(name)}
                      >
                        {columnLabel(columns, name)}
                      </Button>
                    </span>
                  ))}
                </div>
              )}
              <label className="weight-combine-rescale">
                <Button
                  type="button"
                  className="flow-btn"
                  data-active={combineRescale || undefined}
                  aria-pressed={combineRescale}
                  onClick={() => setCombineRescale(current => !current)}
                >
                  Then re-scale to total
                </Button>
                <span className="weight-muted">
                  {combineRescale
                    ? totalMode === 'sample'
                      ? sampleLabel
                      : weightedTotal != null
                        ? `Total ${weightedTotal.toLocaleString('en-GB')}`
                        : 'Set a total on Limits & total'
                    : 'Keep the product as-is'}
                </span>
              </label>
            </div>
          </TabsContent>
          <TabsContent value="other" className="weight-tab-panel">
            <div className="weight-combine">
              <h3>Method</h3>
              <Segmented
                className="weight-pills"
                aria-label="Other weight method"
                value={otherMethod}
                onValueChange={setOtherMethod}
                options={[
                  { value: 'ess', label: 'Effective base' },
                  { value: 'frequency', label: 'Frequency counts' },
                  { value: 'panel', label: 'Panel waves' },
                  { value: 'span', label: 'One span only' },
                  { value: 'file', label: 'From another file' },
                ]}
              />
              <p>{OTHER_METHOD_COPY[otherMethod]}</p>
              {otherMethod === 'ess' ? (
                <div className="weight-other-fields">
                  <label className="weight-other-field">
                    Weight to tighten
                    <ChoiceSelect
                      className="weight-link"
                      aria-label="Weight to tighten"
                      value={essDesign}
                      onValueChange={setEssDesign}
                      options={weightOptions('The current weight')}
                    />
                  </label>
                  <label className="weight-other-field">
                    Within groups of
                    <ChoiceSelect
                      className="weight-link"
                      aria-label="Calibrate within groups of"
                      value={essStratum}
                      onValueChange={setEssStratum}
                      options={[
                        { value: '', label: 'The whole file' },
                        ...groupingColumns(columns, weightColumns, openFile?.n_rows).map(
                          column => ({
                            value: column.name,
                            label: columnLabel(columns, column.name),
                          })
                        ),
                      ]}
                    />
                  </label>
                </div>
              ) : null}
              {otherMethod === 'frequency' ? (
                <div className="weight-other-fields">
                  <label className="weight-other-field">
                    Count column
                    <ChoiceSelect
                      className="weight-link"
                      aria-label="Count column"
                      value={freqColumn}
                      onValueChange={setFreqColumn}
                      options={columnOptions('Choose a column')}
                    />
                  </label>
                  <Button
                    type="button"
                    className="flow-btn"
                    data-active={freqRound || undefined}
                    aria-pressed={freqRound}
                    onClick={() => setFreqRound(current => !current)}
                  >
                    Round to whole cases
                  </Button>
                </div>
              ) : null}
              {otherMethod === 'panel' ? (
                <div className="weight-other-fields">
                  <label className="weight-other-field">
                    Respondent
                    <ChoiceSelect
                      className="weight-link"
                      aria-label="Respondent column"
                      value={panelRespondent}
                      onValueChange={setPanelRespondent}
                      options={columnOptions('Who is the respondent?')}
                    />
                  </label>
                  <label className="weight-other-field">
                    Start from
                    <ChoiceSelect
                      className="weight-link"
                      aria-label="Panel start from weight"
                      value={panelStart}
                      onValueChange={setPanelStart}
                      options={weightOptions('No weight')}
                    />
                  </label>
                  <div className="weight-other-field">
                    Rows per person
                    <Segmented
                      className="weight-pills"
                      aria-label="Rows per person"
                      value={panelMode}
                      onValueChange={setPanelMode}
                      options={[
                        { value: 'per_respondent', label: 'Share the weight across their rows' },
                        { value: 'consistent', label: 'Same weight in every wave' },
                      ]}
                    />
                  </div>
                  <label className="weight-other-field">
                    Total
                    <Input
                      aria-label="Panel weighted total"
                      value={panelTotal}
                      placeholder="optional"
                      onChange={event => setPanelTotal(event.target.value)}
                    />
                  </label>
                </div>
              ) : null}
              {otherMethod === 'span' ? (
                <div className="weight-other-fields">
                  <label className="weight-other-field">
                    Column
                    <ChoiceSelect
                      className="weight-link"
                      aria-label="Span column"
                      value={spanColumn}
                      onValueChange={chooseSpanColumn}
                      options={columnOptions('Choose a column')}
                    />
                  </label>
                  <div className="weight-other-field">
                    Weight
                    <Segmented
                      className="weight-pills"
                      aria-label="Span kind"
                      value={spanKind}
                      onValueChange={setSpanKind}
                      options={[
                        { value: 'levels', label: 'Some categories' },
                        { value: 'range', label: 'A from–to range' },
                      ]}
                    />
                  </div>
                  {spanKind === 'levels' ? (
                    <div
                      className="weight-combine-row"
                      role="group"
                      aria-label="Categories to weight"
                    >
                      {spanChoices.length === 0 ? (
                        <span className="weight-muted">Choose a column to see its categories.</span>
                      ) : null}
                      {spanChoices.map(code => (
                        <Button
                          key={code}
                          type="button"
                          className="flow-btn"
                          data-active={spanLevels.includes(code) || undefined}
                          aria-pressed={spanLevels.includes(code)}
                          onClick={() =>
                            setSpanLevels(current =>
                              current.includes(code)
                                ? current.filter(item => item !== code)
                                : [...current, code]
                            )
                          }
                        >
                          {levelLabel(spanColumn, code)}
                        </Button>
                      ))}
                    </div>
                  ) : (
                    <div className="weight-other-fields">
                      <label className="weight-other-field">
                        From
                        <Input
                          aria-label="Span from"
                          value={spanMin}
                          placeholder="no lower limit"
                          onChange={event => setSpanMin(event.target.value)}
                        />
                      </label>
                      <label className="weight-other-field">
                        To
                        <Input
                          aria-label="Span to"
                          value={spanMax}
                          placeholder="no upper limit"
                          onChange={event => setSpanMax(event.target.value)}
                        />
                      </label>
                    </div>
                  )}
                  <label className="weight-other-field">
                    Start from
                    <ChoiceSelect
                      className="weight-link"
                      aria-label="Span start from weight"
                      value={spanStart}
                      onValueChange={setSpanStart}
                      options={weightOptions('No weight')}
                    />
                  </label>
                  <div className="weight-other-field">
                    Everyone else
                    <Segmented
                      className="weight-pills"
                      aria-label="Rows outside the span"
                      value={spanOutside}
                      onValueChange={setSpanOutside}
                      options={[
                        { value: 'neutral', label: 'Keep at weight 1' },
                        { value: 'exclude', label: 'Leave out (weight 0)' },
                      ]}
                    />
                  </div>
                </div>
              ) : null}
              {otherMethod === 'file' ? (
                <div className="weight-other-fields">
                  <label className="weight-other-field">
                    Other file
                    <ChoiceSelect
                      className="weight-link"
                      aria-label="File to take the weight from"
                      value={fileOther}
                      onValueChange={setFileOther}
                      options={[
                        { value: '', label: 'Choose a file' },
                        ...datasets
                          .filter(row => rowId(row) && rowId(row) !== datasetId)
                          .map(row => ({
                            value: rowId(row),
                            label: [
                              row.original_filename || rowId(row),
                              row.n_rows ? `${row.n_rows.toLocaleString('en-GB')} rows` : '',
                            ]
                              .filter(Boolean)
                              .join(' · '),
                          })),
                      ]}
                    />
                  </label>
                  <label className="weight-other-field">
                    Weight
                    <ChoiceSelect
                      className="weight-link"
                      aria-label="Weight in the other file"
                      value={fileWeight}
                      onValueChange={setFileWeight}
                      options={[
                        { value: '', label: 'Choose a weight' },
                        ...fileColumns.map(column => ({
                          value: column.name,
                          label: columnLabel(fileColumns, column.name),
                        })),
                      ]}
                    />
                  </label>
                  <div className="weight-other-field">
                    Match cases on
                    <ChoiceSelect
                      className="weight-link"
                      aria-label="Matching column in this file"
                      value={fileHereKey}
                      onValueChange={setFileHereKey}
                      options={columnOptions('Column in this file')}
                    />
                    <span className="weight-muted">is the same as</span>
                    <ChoiceSelect
                      className="weight-link"
                      aria-label="Matching column in the other file"
                      value={fileOtherKey}
                      onValueChange={setFileOtherKey}
                      options={[
                        { value: '', label: 'Column in the other file' },
                        ...fileColumns.map(column => ({
                          value: column.name,
                          label: columnLabel(fileColumns, column.name),
                        })),
                      ]}
                    />
                  </div>
                  <div className="weight-other-field">
                    No match
                    <Segmented
                      className="weight-pills"
                      aria-label="Cases with no match"
                      value={fileUnmatched}
                      onValueChange={setFileUnmatched}
                      options={[
                        { value: 'exclude', label: 'Leave the case out' },
                        { value: 'neutral', label: 'Give it weight 1' },
                      ]}
                    />
                  </div>
                  <label className="weight-other-field">
                    Total
                    <Input
                      aria-label="Weighted total from the other file"
                      value={fileTotal}
                      placeholder="optional"
                      onChange={event => setFileTotal(event.target.value)}
                    />
                  </label>
                  {fileMatchLines(fileCheck).length ? (
                    <div className="weight-choice" role="status" aria-label="Match check">
                      {fileMatchLines(fileCheck).map((line, index) => (
                        <p key={line}>{index === 0 ? <strong>{line}</strong> : line}</p>
                      ))}
                      {fileCheck?.efficiency != null ? (
                        <p className="weight-muted">
                          Efficiency {efficiencyPercent(fileCheck.efficiency) || '—'} · effective
                          base {formatEffectiveBase(fileCheck.kish_ess) || '—'}
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                  {fileCheckError ? (
                    <p className="flow-error" role="alert">
                      {fileCheckError}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
          </TabsContent>
        </Tabs>
        <div className="weight-stats" style={tab === 'other' ? { display: 'none' } : undefined}>
          <div>
            <span>Efficiency</span>
            <strong>
              {preview?.efficiency != null
                ? efficiencyPercent(preview.efficiency) || '—'
                : diagnostics
                  ? efficiencyPercent(diagnostics.weighting_efficiency) || '—'
                  : '—'}
            </strong>
          </div>
          <div>
            <span>Effective base</span>
            <strong>
              {formatEffectiveBase(preview?.effective_base ?? diagnostics?.kish_ess) || '—'}
            </strong>
          </div>
          <div>
            <span>Weight range</span>
            <strong>
              {Number.isFinite(Number(preview?.min_weight ?? diagnostics?.min_weight)) &&
              Number.isFinite(Number(preview?.max_weight ?? diagnostics?.max_weight))
                ? `${Number(preview?.min_weight ?? diagnostics?.min_weight).toFixed(2)} to ${Number(
                    preview?.max_weight ?? diagnostics?.max_weight
                  ).toFixed(2)}`
                : '—'}
            </strong>
          </div>
          <div>
            <span>Converged</span>
            <strong>
              {(() => {
                const iterations = diagnostics?.iterations ?? preview?.iterations;
                const converged = diagnostics?.converged ?? preview?.converged;
                if (!iterations) return converged === false ? 'No' : converged ? 'Yes' : '—';
                const noun = iterations === 1 ? 'iteration' : 'iterations';
                return `${converged === false ? 'No' : 'Yes'} (${iterations} ${noun})`;
              })()}
            </strong>
          </div>
        </div>
        {tab !== 'other' && recomputeBy && preview?.groups?.length ? (
          <div className="weight-groups" aria-label="Each group on its own">
            <div className="weight-row weight-head-row">
              <span>{`Each ${columnLabel(columns, recomputeBy)} on its own`}</span>
              <span>Rows</span>
              <span>Effective base</span>
              <span>Efficiency</span>
            </div>
            {preview.groups.map(group => (
              <div className="weight-row" key={group.level}>
                <span>{group.label}</span>
                <span>{group.n.toLocaleString('en-GB')}</span>
                <span>{formatEffectiveBase(group.effective_base ?? undefined) || '—'}</span>
                <span>{efficiencyPercent(group.efficiency ?? undefined) || '—'}</span>
              </div>
            ))}
          </div>
        ) : null}
        {preview?.needs_choice ? (
          <div className="weight-choice" role="alert">
            <p>
              <strong>{preview.audit?.affected_rows || 0} rows have no target category.</strong>{' '}
              Choose what happens to them before saving.
            </p>
            <ul className="weight-choice-detail">
              {describeUncoveredRows(
                preview.audit?.per_variable || [],
                column => columnLabel(columns, column),
                levelLabel
              ).map(line => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <div className="weight-choice-options">
              {(
                [
                  ['keep_unweighted', 'Keep them at weight 1'],
                  ['missing_target', 'Treat missing as its own category'],
                  ['exclude', 'Leave them out (weight 0)'],
                ] as const
              ).map(([value, text]) => (
                <Button
                  key={value}
                  type="button"
                  className="flow-btn"
                  data-active={handling === value || undefined}
                  onClick={() => setHandling(value)}
                >
                  {text}
                </Button>
              ))}
            </div>
            {handling === 'missing_target'
              ? (preview.audit?.per_variable || [])
                  .filter(item => item.missing_rows)
                  .map(item => (
                    <label key={item.column} className="weight-missing-target">
                      Target for missing {item.column}
                      <Input
                        aria-label={`Target percent missing ${item.column}`}
                        value={missingPct[item.column] || ''}
                        onChange={event =>
                          setMissingPct(current => ({
                            ...current,
                            [item.column]: event.target.value,
                          }))
                        }
                      />
                      %
                    </label>
                  ))
              : null}
          </div>
        ) : null}
        {savedName || diagnostics?.missing_category_warning || preview?.warning || error ? (
          <div className="weight-messages">
            {savedName ? (
              <p className="flow-muted">
                Saved as {savedName}. The file you raked stays in the project.
              </p>
            ) : null}
            {diagnostics?.missing_category_warning || (!savedName && preview?.warning) ? (
              <p className="flow-muted">
                {diagnostics?.missing_category_warning || preview?.warning}
              </p>
            ) : null}
            {error ? <p className="flow-error">{error}</p> : null}
          </div>
        ) : null}
        <div className="weight-foot">
          {tab === 'targets' ? (
            <>
              <ChoiceSelect
                className="weight-link"
                aria-label="Add target column"
                value={addColumn}
                onValueChange={value => {
                  setAddColumn(value);
                }}
                options={[
                  { value: '', label: '+ Add target' },
                  ...targetColumns(columns, weightColumns)
                    .filter(column => !groups.some(group => group.column === column.name))
                    .map(column => ({
                      value: column.name,
                      label:
                        column.label && column.label !== column.name ? column.label : column.name,
                    })),
                ]}
              />
              {addColumn ? (
                <Button className="weight-text" type="button" onClick={addTarget}>
                  Add
                </Button>
              ) : null}
              <ChoiceSelect
                className="weight-link"
                aria-label="Load targets from"
                value={sourceDataset}
                onValueChange={setSourceDataset}
                options={[
                  { value: '', label: 'Load targets from…' },
                  ...datasets
                    .filter(row => rowId(row) && rowId(row) !== datasetId)
                    .map(row => ({
                      value: rowId(row),
                      label: row.original_filename || rowId(row),
                    })),
                ]}
              />
              {sourceDataset ? (
                <Button className="weight-text" type="button" onClick={loadTargets}>
                  Load
                </Button>
              ) : null}
            </>
          ) : null}
          <span className="sheet-spacer" />
          {previewing && !saved && (tab === 'targets' || tab === 'limits') ? (
            <span className="flow-muted weight-previewing">Updating…</span>
          ) : null}
          <Button className="flow-btn" type="button" onClick={onClose}>
            {saved ? 'Close' : 'Cancel'}
          </Button>
          {saved ? (
            <Button
              className="flow-btn primary"
              type="button"
              onClick={() => {
                onAdopted?.(saved.id);
                onClose();
              }}
            >
              Open weighted file
            </Button>
          ) : (
            <Button
              className="flow-btn primary"
              type="button"
              disabled={
                !datasetId ||
                busy ||
                (tab === 'combine'
                  ? combineColumns.length < 2
                  : tab === 'other'
                    ? !otherReady
                    : needsChoice ||
                      (totalMode !== 'sample' && weightedTotal == null) ||
                      requestBody(false) == null)
              }
              onClick={save}
            >
              {busy ? 'Saving…' : 'Save as new weight'}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
