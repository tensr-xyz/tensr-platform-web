'use client';

import { ReactNode, useEffect, useRef, useState } from 'react';
import { useAnalysisSetupStore } from '@/stores/analysis-setup-store';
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
import { Input } from '@/components/atoms/input';
import { Label } from '@/components/atoms/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/atoms/select';
import { Textarea } from '@/components/atoms/text-area';
import { ChoiceModellingDialog } from '@/components/templates/analysis/choice-modelling';
import { apiClient } from '@/lib/api-client';
import { formatApiErrorMessage } from '@/lib/api-error';
import {
  buildCalibration,
  parseCalibrationRows,
  suggestedInputs,
  type CalibrationInputs,
  type CalibrationRow,
} from '@/lib/calibration-factors';
import {
  isTechniqueRun,
  openSurveyTechniqueReport,
  techniqueRun,
} from '@/lib/survey-technique-report';
import {
  columnOptions,
  emptyColumnsMessage,
  labelFor,
  optionsForKind,
  type ColumnOption,
  type DialogColumnKind,
  type SchemaColumn,
} from '@/lib/dialog-columns';
import { fetchDatasetMetadataDocument } from '@/lib/dataset-metadata';
import { suggestedPassCodes, type StageAnswerRow } from '@/lib/brand-funnel-stage-codes';
import { WORKSPACE_DATASET_REQUIRED } from '@/lib/workspace-dataset';
import { useWorkspaceDataset } from '@/hooks/use-workspace-dataset';
import { Loader } from '@/components/molecules/loading';

/** The dataset every dialog here runs on: the project's active one, from any page. */
function useWorkspaceColumns() {
  const { datasetId, columns, options, loadingColumns } = useWorkspaceDataset();
  return { datasetId, columns, options, loadingColumns };
}

function ColumnSelect({
  value,
  onValueChange,
  columns,
  options,
  emptyLabel = 'Select',
}: {
  value: string;
  onValueChange: (value: string) => void;
  columns: string[];
  /** Question labels for the columns. Without them the column names show. */
  options?: ColumnOption[];
  emptyLabel?: string;
}) {
  return (
    <Select
      value={value || '__none__'}
      onValueChange={next => onValueChange(next === '__none__' ? '' : next)}
    >
      <SelectTrigger className="w-full text-sm">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="__none__">{emptyLabel}</SelectItem>
        {columns.map(column => (
          <SelectItem key={column} value={column}>
            {options ? labelFor(options, column) : column}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function AgencyDialog({
  title,
  trigger,
  children: fields,
  onRun,
  runDisabled = false,
}: {
  title: string;
  trigger: ReactNode;
  children: ReactNode;
  onRun: () => Promise<unknown>;
  /** Keep Run off until the dialog has what the technique needs. */
  runDisabled?: boolean;
}) {
  const { datasetId: workspaceDatasetId, tabName } = useWorkspaceDataset();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        {fields}
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        {result ? <pre className="max-h-48 overflow-auto text-xs">{result}</pre> : null}
        <DialogFooter>
          <Button
            disabled={busy || runDisabled}
            onClick={async () => {
              setBusy(true);
              setError(null);
              try {
                const out = await onRun();
                if (isTechniqueRun(out)) {
                  const datasetId = workspaceDatasetId;
                  if (!datasetId) throw new Error(WORKSPACE_DATASET_REQUIRED);
                  const runId = String((out.payload as { run_id?: string }).run_id || '');
                  if (runId) {
                    useAnalysisSetupStore.getState().noteRun({
                      op: out.reportRequest.op,
                      runId,
                      datasetId,
                    });
                  }
                  openSurveyTechniqueReport({
                    datasetId,
                    op: out.reportRequest.op,
                    parameters: out.reportRequest.parameters,
                    response: out.payload,
                    sourceTabName: tabName,
                  });
                  setResult(null);
                  setOpen(false);
                  return;
                }
                setResult(JSON.stringify(out, null, 2));
              } catch (err) {
                setError(formatApiErrorMessage(err));
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? 'Running…' : 'Run'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function CustomTablesDialog({ children }: { children: ReactNode }) {
  const { datasetId, columns } = useWorkspaceColumns();
  const [stub, setStub] = useState('');
  const [banner, setBanner] = useState('');
  const [nest, setNest] = useState('');
  const [specId, setSpecId] = useState<string | null>(null);
  const [stat, setStat] = useState('column_proportion');
  const [mr, setMr] = useState('respondents');
  const [grids, setGrids] = useState(true);
  return (
    <AgencyDialog
      title="Custom Tables"
      trigger={children}
      onRun={async () => {
        if (!datasetId) throw new Error(WORKSPACE_DATASET_REQUIRED);
        if (!stub || !banner) throw new Error('Choose a stub and a banner');
        const bannerSpec: Record<string, unknown> = { column: banner };
        if (nest) bannerSpec.nested = [{ column: nest }];
        const out = await apiClient.datasets.tables.create(datasetId, {
          stubs: [{ column: stub }],
          banner: [bannerSpec],
          statistics: [stat],
          mr_percent: mr,
          flatten_grids: grids,
          nest_banners: Boolean(nest),
        });
        setSpecId(out.spec?.id || out.spec_id || null);
        return out;
      }}
    >
      <div className="space-y-3">
        <Label>Stub</Label>
        <ColumnSelect value={stub} onValueChange={setStub} columns={columns} />
        <Label>Banner</Label>
        <ColumnSelect value={banner} onValueChange={setBanner} columns={columns} />
        <Label>Nest (optional)</Label>
        <ColumnSelect value={nest} onValueChange={setNest} columns={columns} emptyLabel="None" />
        <Label>Statistic</Label>
        <Select value={stat} onValueChange={setStat}>
          <SelectTrigger className="w-full text-sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="column_proportion">Column %</SelectItem>
            <SelectItem value="row_proportion">Row %</SelectItem>
          </SelectContent>
        </Select>
        <Label>Multiple response %</Label>
        <Select value={mr} onValueChange={setMr}>
          <SelectTrigger className="w-full text-sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="respondents">% respondents</SelectItem>
            <SelectItem value="responses">% responses</SelectItem>
          </SelectContent>
        </Select>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={grids} onCheckedChange={checked => setGrids(checked === true)} />
          Flatten grids
        </label>
        {specId && datasetId ? (
          <div className="flex flex-wrap gap-2 text-sm">
            <Button
              type="button"
              variant="outline"
              onClick={() => apiClient.datasets.tables.refresh(datasetId, specId)}
            >
              Refresh
            </Button>
            {(['xlsx', 'pptx', 'docx'] as const).map(kind => (
              <Button
                key={kind}
                type="button"
                variant="outline"
                onClick={() => {
                  void import('@/lib/custom-tables/api').then(({ downloadTableExport }) =>
                    downloadTableExport(datasetId, specId, kind)
                  );
                }}
              >
                {kind.toUpperCase()}
              </Button>
            ))}
          </div>
        ) : null}
      </div>
    </AgencyDialog>
  );
}

export function RakeWeightsDialog({ children }: { children: ReactNode }) {
  const { datasetId, columns } = useWorkspaceColumns();
  const [column, setColumn] = useState('');
  const [targets, setTargets] = useState('{"Male": 0.5, "Female": 0.5}');
  return (
    <AgencyDialog
      title="Rake Weights"
      trigger={children}
      onRun={async () => {
        if (!datasetId) throw new Error(WORKSPACE_DATASET_REQUIRED);
        return apiClient.datasets.weights.rake(datasetId, {
          categorical_targets: { [column]: JSON.parse(targets) },
        });
      }}
    >
      <div className="space-y-3">
        <Label>Category column</Label>
        <ColumnSelect value={column} onValueChange={setColumn} columns={columns} />
        <Label>Targets JSON</Label>
        <Input value={targets} onChange={e => setTargets(e.target.value)} />
      </div>
    </AgencyDialog>
  );
}

export function FuseWavesDialog({ children }: { children: ReactNode }) {
  const { datasetId } = useWorkspaceColumns();
  const [other, setOther] = useState('');
  return (
    <AgencyDialog
      title="Fuse Waves"
      trigger={children}
      onRun={async () => {
        if (!datasetId) throw new Error(WORKSPACE_DATASET_REQUIRED);
        if (!other) throw new Error('Second dataset id required');
        const parameters = {
          dataset_ids: [datasetId, other],
          wave_names: ['wave_1', 'wave_2'],
        };
        const payload = await apiClient.datasets.intake.fuseDatasets(parameters);
        return techniqueRun(payload, { op: 'fuse_waves', parameters });
      }}
    >
      <div className="space-y-3">
        <Label>Other dataset id</Label>
        <Input value={other} onChange={e => setOther(e.target.value)} />
      </div>
    </AgencyDialog>
  );
}

export function BatchTablesDialog({ children }: { children: ReactNode }) {
  const { datasetId, columns } = useWorkspaceColumns();
  const [banner, setBanner] = useState('');
  return (
    <AgencyDialog
      title="Batch Tables"
      trigger={children}
      onRun={async () => {
        if (!datasetId) throw new Error(WORKSPACE_DATASET_REQUIRED);
        const parameters = {
          banner: [{ column: banner }],
          stub_columns: columns.filter(c => c !== banner),
          sort_by_significance: true,
        };
        const payload = await apiClient.datasets.tables.batch(datasetId, parameters);
        return techniqueRun(payload, { op: 'batch_tables', parameters });
      }}
    >
      <div className="space-y-3">
        <Label>Banner</Label>
        <ColumnSelect value={banner} onValueChange={setBanner} columns={columns} />
        <p className="text-xs text-muted-foreground">
          One banner × every other question. Smart Tables is sort/cull by significance.
        </p>
      </div>
    </AgencyDialog>
  );
}

export function OpenTextCodingDialog({ children }: { children: ReactNode }) {
  const { datasetId, columns } = useWorkspaceColumns();
  const [text, setText] = useState('');
  const [codes, setCodes] = useState('[]');
  const [useModel, setUseModel] = useState(false);
  const [confirmSend, setConfirmSend] = useState(false);
  const [notice, setNotice] = useState(
    'Propose a codeframe, edit or merge codes, then apply. Verbatims stay here unless you opt in.'
  );
  return (
    <AgencyDialog
      title="Open-text coding"
      trigger={children}
      onRun={async () => {
        if (!datasetId) throw new Error(WORKSPACE_DATASET_REQUIRED);
        const parsed = JSON.parse(codes) as Array<Record<string, unknown>>;
        let jobId: string | undefined;
        let payload: Record<string, unknown> = {};
        do {
          payload = await apiClient.datasets.openEnd.apply(datasetId, {
            text_column: text,
            codes: parsed,
            job_id: jobId,
          });
          jobId = typeof payload.job_id === 'string' ? payload.job_id : undefined;
        } while (payload.done === false && jobId);
        return techniqueRun(payload, {
          op: 'open_end_coding',
          parameters: { text_column: text },
        });
      }}
    >
      <div className="space-y-3">
        <p className="text-xs text-muted-foreground">{notice}</p>
        <Label>Text column</Label>
        <ColumnSelect value={text} onValueChange={setText} columns={columns} />
        <label className="flex items-center gap-2 text-xs">
          <Checkbox checked={useModel} onCheckedChange={checked => setUseModel(checked === true)} />
          Suggest codes with the model
        </label>
        {useModel ? (
          <label className="flex items-center gap-2 text-xs">
            <Checkbox
              checked={confirmSend}
              onCheckedChange={checked => setConfirmSend(checked === true)}
            />
            Verbatims are sent to the model
          </label>
        ) : null}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-auto px-2 py-1 text-xs"
          onClick={async () => {
            if (!datasetId || !text) return;
            const proposed = await apiClient.datasets.openEnd.propose(datasetId, {
              text_column: text,
              use_model: useModel,
              confirm_verbatims_sent: confirmSend,
            });
            setCodes(JSON.stringify(proposed.codes ?? [], null, 2));
            if (typeof proposed.notice === 'string') setNotice(proposed.notice);
          }}
        >
          Propose codeframe
        </Button>
        <Label>Codes (edit, merge, or split before apply)</Label>
        <Textarea
          className="min-h-28 w-full font-mono text-xs"
          value={codes}
          onChange={e => setCodes(e.target.value)}
        />
      </div>
    </AgencyDialog>
  );
}

function MultiColumnPicker({
  value,
  onChange,
  columns,
  options,
  kind = 'any',
  loading = false,
  searchable = false,
  fileHasColumns,
}: {
  value: string;
  onChange: (value: string) => void;
  columns: string[];
  /** Question labels and kinds. Without them every column is offered by its name. */
  options?: ColumnOption[];
  kind?: DialogColumnKind;
  loading?: boolean;
  searchable?: boolean;
  /** True when the file has columns, even if this picker offers none of them. */
  fileHasColumns?: boolean;
}) {
  const [query, setQuery] = useState('');
  const offered = options ? optionsForKind(options, kind).map(option => option.name) : columns;
  const needle = query.trim().toLowerCase();
  const visible = needle
    ? offered.filter(column => {
        const shown = options ? labelFor(options, column) : column;
        return shown.toLowerCase().includes(needle) || column.toLowerCase().includes(needle);
      })
    : offered;
  const selected = new Set(
    value
      .split(',')
      .map(item => item.trim())
      .filter(Boolean)
  );
  return (
    <div className="space-y-1">
      {searchable ? (
        <Input
          value={query}
          placeholder="Search questions"
          aria-label="Search questions"
          onChange={event => setQuery(event.target.value)}
        />
      ) : null}
      <div className="max-h-40 space-y-1 overflow-auto rounded-md border border-border p-2">
        {visible.length ? (
          visible.map(column => {
            const shown = options ? labelFor(options, column) : column;
            return (
              <label key={column} className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={selected.has(column)}
                  aria-label={shown}
                  onCheckedChange={checked => {
                    const next = new Set(selected);
                    if (checked === true) next.add(column);
                    else next.delete(column);
                    onChange(offered.filter(name => next.has(name)).join(', '));
                  }}
                />
                {shown}
              </label>
            );
          })
        ) : loading ? (
          <Loader size="sm" message="Loading columns" />
        ) : (
          <p className="text-xs text-muted-foreground">
            {needle && offered.length
              ? 'No questions match that search.'
              : emptyColumnsMessage(kind, false, fileHasColumns ?? columns.length > 0)}
          </p>
        )}
      </div>
    </div>
  );
}

function schemaFromMetadata(document: {
  columns?: unknown;
  column_metadata?: Record<string, unknown>;
}): SchemaColumn[] {
  if (Array.isArray(document.columns) && document.columns.length) {
    return document.columns as SchemaColumn[];
  }
  return Object.entries(document.column_metadata || {}).map(([name, info]) => ({
    ...((info && typeof info === 'object' ? info : {}) as SchemaColumn),
    name,
  }));
}

function TechniqueColumnDialog({
  title,
  path,
  analysisOp,
  fields,
  children,
}: {
  title: string;
  path: string;
  analysisOp: string;
  fields: {
    key: string;
    label: string;
    multi?: boolean;
    /** Only counts and amounts are offered, never coded choices. */
    kind?: DialogColumnKind;
    numeric?: boolean;
    /** Free text (a point on the map), not a column. */
    text?: boolean;
    /** Comma-separated free text sent as a list. */
    list?: boolean;
    /** Free text parsed as JSON (array or object). */
    json?: boolean;
    /** One of a few named options; the first is the default. */
    choices?: { value: string; label: string; hint: string }[];
    hint?: string;
  }[];
  children: ReactNode;
}) {
  const { datasetId, columns, options, loadingColumns } = useWorkspaceColumns();
  const setupInitialBody = useAnalysisSetupStore(s => s.setupInitialBody);
  const [values, setValues] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!setupInitialBody) return;
    const seeded: Record<string, string> = {};
    for (const [key, raw] of Object.entries(setupInitialBody)) {
      if (raw == null || raw === '') continue;
      seeded[key] = typeof raw === 'string' ? raw : String(raw);
    }
    if (Object.keys(seeded).length) setValues(prev => ({ ...seeded, ...prev }));
  }, [setupInitialBody]);
  return (
    <AgencyDialog
      title={title}
      trigger={children}
      onRun={async () => {
        if (!datasetId) throw new Error(WORKSPACE_DATASET_REQUIRED);
        const body: Record<string, unknown> = {};
        for (const field of fields) {
          if (field.numeric) {
            const raw = (values[field.key] || '').trim();
            if (!raw) continue;
            const parsed = Number(raw);
            if (Number.isFinite(parsed) && parsed > 0) body[field.key] = parsed;
            continue;
          }
          if (field.choices) {
            const picked = values[field.key] || field.choices[0].value;
            if (picked === 'true' || picked === 'false') {
              body[field.key] = picked === 'true';
            } else {
              body[field.key] = picked;
            }
            continue;
          }
          if (field.json) {
            const raw = (values[field.key] || '').trim();
            if (!raw) continue;
            try {
              body[field.key] = JSON.parse(raw);
            } catch {
              throw new Error(`${field.label} must be valid JSON`);
            }
            continue;
          }
          if (field.text || field.list) {
            const raw = (values[field.key] || '').trim();
            if (!raw) continue;
            body[field.key] = field.list
              ? raw
                  .split(',')
                  .map(s => s.trim())
                  .filter(Boolean)
              : raw;
            continue;
          }
          if (field.multi) {
            const selected = (values[field.key] || '')
              .split(',')
              .map(s => s.trim())
              .filter(Boolean);
            if (selected.length) body[field.key] = selected;
            continue;
          }
          if (values[field.key]) body[field.key] = values[field.key];
        }
        const payload = await apiClient.datasets.techniques.run(datasetId, path, body);
        return techniqueRun(payload, { op: analysisOp, parameters: body });
      }}
    >
      <div className="space-y-3">
        {fields.map(field => (
          <div key={field.key}>
            <Label>{field.label}</Label>
            {field.choices ? (
              <div className="flex gap-2">
                {field.choices.map(choice => {
                  const selected = (values[field.key] || field.choices![0].value) === choice.value;
                  return (
                    <Button
                      key={choice.value}
                      type="button"
                      variant="outline"
                      aria-pressed={selected}
                      onClick={() => setValues(v => ({ ...v, [field.key]: choice.value }))}
                      className={`h-auto flex-1 flex-col items-start gap-0.5 px-3 py-2 text-left font-normal ${
                        selected ? 'border-primary bg-primary/5' : ''
                      }`}
                    >
                      <span className="text-sm font-medium">{choice.label}</span>
                      <span className="text-xs text-muted-foreground">{choice.hint}</span>
                    </Button>
                  );
                })}
              </div>
            ) : field.text || field.list || field.json ? (
              field.json ? (
                <Textarea
                  value={values[field.key] || ''}
                  placeholder={field.hint}
                  rows={4}
                  className="text-sm font-mono"
                  onChange={e => setValues(v => ({ ...v, [field.key]: e.target.value }))}
                />
              ) : (
                <Input
                  value={values[field.key] || ''}
                  placeholder={field.hint}
                  onChange={e => setValues(v => ({ ...v, [field.key]: e.target.value }))}
                />
              )
            ) : field.multi ? (
              <MultiColumnPicker
                value={values[field.key] || ''}
                onChange={next => setValues(v => ({ ...v, [field.key]: next }))}
                columns={columns}
                options={options}
                kind={field.kind}
                loading={loadingColumns}
              />
            ) : field.numeric ? (
              <Input
                type="number"
                min={1}
                value={values[field.key] || ''}
                onChange={e => setValues(v => ({ ...v, [field.key]: e.target.value }))}
              />
            ) : (
              <ColumnSelect
                value={values[field.key] || ''}
                onValueChange={next => setValues(v => ({ ...v, [field.key]: next }))}
                columns={columns}
                options={options}
              />
            )}
          </div>
        ))}
      </div>
    </AgencyDialog>
  );
}

export const TurfDialog = ({ children }: { children: ReactNode }) => (
  <TechniqueColumnDialog
    title="TURF"
    path="turf"
    analysisOp="turf"
    fields={[
      { key: 'items', label: 'Items', multi: true },
      { key: 'k', label: 'Portfolio size', numeric: true },
      { key: 'k_min', label: 'Minimum portfolio size', numeric: true },
      { key: 'k_max', label: 'Maximum portfolio size', numeric: true },
      { key: 'forced_items', label: 'Must include', multi: true },
      { key: 'banned_items', label: 'Must exclude', multi: true },
      {
        key: 'method',
        label: 'Search',
        choices: [
          { value: 'exhaustive', label: 'Exhaustive', hint: 'Try every combination' },
          { value: 'greedy', label: 'Greedy', hint: 'Faster stepwise search' },
        ],
      },
    ]}
  >
    {children}
  </TechniqueColumnDialog>
);
export const DriversDialog = ({ children }: { children: ReactNode }) => (
  <TechniqueColumnDialog
    title="Driver Analysis"
    path="drivers"
    analysisOp="drivers"
    fields={[
      { key: 'outcome', label: 'Outcome' },
      { key: 'drivers', label: 'Drivers', multi: true },
      {
        key: 'method',
        label: 'Method',
        choices: [
          { value: 'johnson', label: 'Johnson', hint: 'Relative weights (default)' },
          { value: 'shapley', label: 'Shapley', hint: 'Exact Shapley value regression' },
          { value: 'pls', label: 'PLS', hint: 'Partial least squares' },
          { value: 'ridge', label: 'Ridge', hint: 'Ridge coefficients as importance' },
          {
            value: 'random_forest',
            label: 'Random forest',
            hint: 'Tree importance shares',
          },
          {
            value: 'jaccard',
            label: 'Jaccard',
            hint: 'Binary themes / flags vs a dichotomised outcome',
          },
          {
            value: 'hb',
            label: 'Hierarchical Bayes',
            hint: 'Bayesian shrinkage importance shares',
          },
        ],
      },
      {
        key: 'stacked_brands',
        label: 'Stacked brands (optional JSON)',
        json: true,
        hint: '[{"brand":"Brand A","outcome":"sat_a","drivers":["trust_a","value_a"]}, …] — same driver order = same attribute',
      },
    ]}
  >
    {children}
  </TechniqueColumnDialog>
);
export const CorrespondenceDialog = ({ children }: { children: ReactNode }) => (
  <TechniqueColumnDialog
    title="Correspondence Analysis"
    path="correspondence"
    analysisOp="correspondence"
    fields={[
      // One question, or several option columns of a multi-select set (each option becomes a point).
      { key: 'row_column', label: 'Rows', multi: true },
      { key: 'column_column', label: 'Columns', multi: true },
      {
        key: 'wave_column',
        label: 'Wave (optional — trend arrows between waves)',
      },
      {
        key: 'n_components',
        label: 'Dimensions (2 or 3+)',
        numeric: true,
        hint: 'Use 3 for 3D pairwise maps',
      },
      {
        key: 'include_moonplot',
        label: 'Moonplot',
        choices: [
          { value: 'true', label: 'Include', hint: 'Brands as points, attributes as moons' },
          { value: 'false', label: 'Skip', hint: 'Map only' },
        ],
      },
      {
        key: 'supplementary_rows',
        label: 'Rows to plot without fitting (optional)',
        list: true,
        hint: 'Names separated by commas',
      },
      {
        key: 'supplementary_columns',
        label: 'Columns to plot without fitting (optional)',
        list: true,
        hint: 'Names separated by commas',
      },
      {
        key: 'focus',
        label: 'Rotate map to (optional)',
        text: true,
        hint: 'A row or column name',
      },
    ]}
  >
    {children}
  </TechniqueColumnDialog>
);
export const VanWestendorpDialog = ({ children }: { children: ReactNode }) => (
  <TechniqueColumnDialog
    title="Van Westendorp"
    path="van-westendorp"
    analysisOp="van_westendorp"
    fields={[
      { key: 'too_cheap', label: 'Too cheap' },
      { key: 'cheap', label: 'Cheap' },
      { key: 'expensive', label: 'Expensive' },
      { key: 'too_expensive', label: 'Too expensive' },
    ]}
  >
    {children}
  </TechniqueColumnDialog>
);
export const GaborGrangerDialog = ({ children }: { children: ReactNode }) => (
  <TechniqueColumnDialog
    title="Gabor-Granger"
    path="gabor-granger"
    analysisOp="gabor_granger"
    fields={[
      { key: 'price_column', label: 'Price' },
      { key: 'buy_column', label: 'Buy' },
    ]}
  >
    {children}
  </TechniqueColumnDialog>
);
export const NpsDialog = ({ children }: { children: ReactNode }) => (
  <TechniqueColumnDialog
    title="NPS"
    path="nps"
    analysisOp="nps"
    fields={[
      { key: 'score_column', label: 'Score' },
      { key: 'group_column', label: 'Group' },
    ]}
  >
    {children}
  </TechniqueColumnDialog>
);
export function CalibratedPurchaseIntentDialog({ children }: { children: ReactNode }) {
  const { datasetId, columns, options, loadingColumns } = useWorkspaceColumns();
  // /schema omits value labels, so the intent filter reads GET /metadata.
  const [intentSchema, setIntentSchema] = useState<SchemaColumn[] | null>(null);
  const [picked, setPicked] = useState('');
  const [group, setGroup] = useState('');
  const [rows, setRows] = useState<CalibrationRow[]>([]);
  const [inputs, setInputs] = useState<CalibrationInputs>({});
  const [loadError, setLoadError] = useState<string | null>(null);
  const seededFor = useRef<string | null>(null);
  const selected = picked
    .split(',')
    .map(item => item.trim())
    .filter(Boolean);
  const first = selected[0] ?? '';
  const intentOptions = optionsForKind(columnOptions(columns, intentSchema), 'intent');
  const intentColumns = intentOptions.map(option => option.name);
  const intentKey = intentColumns.join('\0');
  const intentLoading = loadingColumns || (Boolean(datasetId) && intentSchema === null);

  const loadAnswers = async (column: string) => {
    if (!datasetId || !column) {
      setRows([]);
      setInputs({});
      return;
    }
    try {
      const payload = await apiClient.datasets.techniques.run(
        datasetId,
        'calibrated-purchase-intent/categories',
        { column }
      );
      const next = parseCalibrationRows(payload);
      setRows(next);
      setInputs(suggestedInputs(next));
      setLoadError(null);
    } catch (err) {
      setRows([]);
      setInputs({});
      setLoadError(err instanceof Error ? err.message : String(err));
    }
  };

  useEffect(() => {
    if (!datasetId) {
      setIntentSchema(null);
      return;
    }
    let cancelled = false;
    setIntentSchema(null);
    seededFor.current = null;
    void fetchDatasetMetadataDocument(datasetId)
      .then(document => {
        if (!cancelled) setIntentSchema(schemaFromMetadata(document));
      })
      .catch(() => {
        if (!cancelled) setIntentSchema([]);
      });
    return () => {
      cancelled = true;
    };
  }, [datasetId]);

  useEffect(() => {
    if (!datasetId || intentSchema === null || seededFor.current === datasetId) return;
    seededFor.current = datasetId;
    const names = intentKey ? intentKey.split('\0') : [];
    setPicked(names.join(', '));
    if (names[0]) void loadAnswers(names[0]);
    else {
      setRows([]);
      setInputs({});
    }
    // loadAnswers closes over datasetId; the seed runs once per dataset.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datasetId, intentSchema, intentKey]);

  return (
    <AgencyDialog
      title="Calibrated purchase intent"
      trigger={children}
      runDisabled={!selected.length}
      onRun={async () => {
        if (!datasetId) throw new Error(WORKSPACE_DATASET_REQUIRED);
        if (!selected.length) throw new Error('Choose at least one purchase intent question');
        const { calibration, error } = buildCalibration(rows, inputs);
        if (error) throw new Error(error);
        const body: Record<string, unknown> =
          selected.length > 1 ? { columns: selected } : { column: first };
        if (group) body.group_column = group;
        if (calibration) body.calibration = calibration;
        const payload = await apiClient.datasets.techniques.run(
          datasetId,
          'calibrated-purchase-intent',
          body
        );
        return techniqueRun(payload, { op: 'calibrated_purchase_intent', parameters: body });
      }}
    >
      <div className="space-y-3">
        <p className="text-xs text-muted-foreground">
          Turns each answer into a score and averages it, so a “probably” counts for less than a
          “definitely”. One row per concept.
        </p>
        <div>
          <Label>Purchase intent questions</Label>
          <MultiColumnPicker
            value={picked}
            onChange={next => {
              setPicked(next);
              const nextFirst = next.split(',')[0]?.trim() ?? '';
              if (nextFirst !== first) void loadAnswers(nextFirst);
            }}
            columns={intentColumns}
            options={intentOptions}
            kind="intent"
            loading={intentLoading}
            searchable
            fileHasColumns={columns.length > 0}
          />
        </div>
        <div>
          <Label>Group (optional)</Label>
          <ColumnSelect
            value={group}
            onValueChange={setGroup}
            columns={columns}
            options={options}
            emptyLabel="No group"
          />
        </div>
        {rows.length ? (
          <div className="space-y-2">
            <div className="flex items-baseline justify-between">
              <Label>How much each answer counts · 0 to 100</Label>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-auto px-1 py-0 text-xs"
                onClick={() => setInputs(suggestedInputs(rows))}
              >
                Reset to suggested
              </Button>
            </div>
            <div className="max-h-56 overflow-auto rounded-md border border-border">
              {rows.map(row => (
                <div
                  key={row.category}
                  className="flex items-center gap-3 border-b border-border px-3 py-1.5 last:border-b-0"
                >
                  <span className="flex-1 text-sm">{row.label}</span>
                  <span className="w-16 text-right text-sm text-muted-foreground">
                    {row.n.toLocaleString()}
                  </span>
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    aria-label={`How much “${row.label}” counts`}
                    className="h-8 w-20"
                    value={inputs[row.category] ?? ''}
                    onChange={e => setInputs(v => ({ ...v, [row.category]: e.target.value }))}
                  />
                </div>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              {rows.some(row => row.factor !== null)
                ? 'Suggested from the answer wording: 75 / 25 / 10 / 5 / 0 from the top box down. Change them to match how your category converts.'
                : 'Say how much each answer counts. Leave all blank if the question is already a score.'}
            </p>
          </div>
        ) : null}
        {loadError ? <p className="text-xs text-destructive">{loadError}</p> : null}
      </div>
    </AgencyDialog>
  );
}
export const ShareOfWalletDialog = ({ children }: { children: ReactNode }) => (
  <TechniqueColumnDialog
    title="Share of wallet"
    path="share-of-wallet"
    analysisOp="share_of_wallet"
    fields={[
      { key: 'columns', label: 'Volume by brand', multi: true, kind: 'volume' },
      {
        key: 'method',
        label: 'How to share it out',
        choices: [
          { value: 'volumetric', label: 'By volume', hint: 'Heavy buyers count more' },
          { value: 'case_average', label: 'Per person', hint: 'Everyone counts the same' },
        ],
      },
      { key: 'group_column', label: 'Group (optional)' },
    ]}
  >
    {children}
  </TechniqueColumnDialog>
);
export function FunnelDialog({ children }: { children: ReactNode }) {
  const { datasetId, columns, options, loadingColumns, tabName } = useWorkspaceDataset();
  const [open, setOpen] = useState(false);
  const [stages, setStages] = useState('');
  const [brandsAsColumns, setBrandsAsColumns] = useState(true);
  const [answers, setAnswers] = useState<Record<string, StageAnswerRow[]>>({});
  const [picked, setPicked] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const selected = stages
    .split(',')
    .map(item => item.trim())
    .filter(Boolean);

  const loadStage = async (column: string) => {
    if (!datasetId || !column) return;
    try {
      const payload = await apiClient.datasets.techniques.run(datasetId, 'funnel/categories', {
        column,
      });
      const rows = Array.isArray((payload as { categories?: StageAnswerRow[] }).categories)
        ? ((payload as { categories: StageAnswerRow[] }).categories || []).map(row => ({
            category: String(row.category ?? ''),
            label: String(row.label ?? row.category ?? ''),
            n: Number(row.n) || 0,
          }))
        : [];
      setAnswers(current => ({ ...current, [column]: rows }));
      setPicked(current => ({
        ...current,
        [column]: current[column]?.length ? current[column]! : suggestedPassCodes(rows),
      }));
    } catch {
      setAnswers(current => ({ ...current, [column]: [] }));
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Brand Funnel</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Stage columns</Label>
            <MultiColumnPicker
              value={stages}
              onChange={next => {
                setStages(next);
                const names = next
                  .split(',')
                  .map(item => item.trim())
                  .filter(Boolean);
                for (const name of names) void loadStage(name);
              }}
              columns={columns}
              options={options}
              loading={loadingColumns}
            />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={brandsAsColumns}
              onCheckedChange={checked => setBrandsAsColumns(checked === true)}
            />
            Brands as columns (same stages for every brand in the file)
          </label>
          {selected.map(column => {
            const rows = answers[column] || [];
            if (!rows.length) return null;
            const chosen = new Set(picked[column] || []);
            return (
              <div key={column} className="space-y-1">
                <Label>Passing answers · {options ? labelFor(options, column) : column}</Label>
                <div className="max-h-40 overflow-auto rounded-md border border-border">
                  {rows.map(row => (
                    <label
                      key={row.category}
                      className="flex items-center gap-2 border-b border-border px-3 py-1.5 text-sm last:border-b-0"
                    >
                      <Checkbox
                        checked={chosen.has(row.category)}
                        onCheckedChange={checked => {
                          setPicked(current => {
                            const next = new Set(current[column] || []);
                            if (checked === true) next.add(row.category);
                            else next.delete(row.category);
                            return { ...current, [column]: [...next] };
                          });
                        }}
                      />
                      <span className="flex-1">{row.label}</span>
                      <span className="text-xs text-muted-foreground">
                        {row.n.toLocaleString()}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            );
          })}
          {error ? (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
        </div>
        <DialogFooter>
          <Button
            disabled={busy || !datasetId || selected.length < 1}
            onClick={async () => {
              if (!datasetId) return;
              setBusy(true);
              setError(null);
              try {
                const stage_codes = selected.map(column => picked[column] || []);
                const body: Record<string, unknown> = {
                  stages: selected,
                  brands_as_columns: brandsAsColumns,
                };
                if (stage_codes.some(codes => codes.length)) body.stage_codes = stage_codes;
                const payload = await apiClient.datasets.techniques.run(datasetId, 'funnel', body);
                const run = techniqueRun(payload, { op: 'funnel', parameters: body });
                const runId = String((payload as { run_id?: string }).run_id || '');
                if (runId) {
                  useAnalysisSetupStore.getState().noteRun({
                    op: 'funnel',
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
            {busy ? 'Running…' : 'Run'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function MaxDiffDialog({ children }: { children: ReactNode }) {
  return <ChoiceModellingDialog mode="maxdiff">{children}</ChoiceModellingDialog>;
}

export function ConjointDialog({ children }: { children: ReactNode }) {
  return <ChoiceModellingDialog mode="cbc">{children}</ChoiceModellingDialog>;
}

export function ConvertAlchemerChoiceDialog({ children }: { children: ReactNode }) {
  const { datasetId } = useWorkspaceColumns();
  const [csvText, setCsvText] = useState('');
  return (
    <AgencyDialog
      title="Convert Alchemer choice data"
      trigger={children}
      onRun={async () => {
        if (!datasetId) throw new Error(WORKSPACE_DATASET_REQUIRED);
        const parameters = csvText.trim() ? { csv_text: csvText } : {};
        const payload = await apiClient.datasets.analyze.run(
          datasetId,
          'convert_alchemer_choice',
          parameters
        );
        return techniqueRun(payload, { op: 'convert_alchemer_choice', parameters });
      }}
    >
      <div className="space-y-3 text-sm">
        <p className="text-muted-foreground">
          Uses the active dataset when it is an Alchemer MaxDiff or Conjoint export (Response ID
          plus Combination/Best/Worst, or Set Number/Card Number/Score). You can also paste the CSV
          below.
        </p>
        <Label>Paste Alchemer CSV (optional)</Label>
        <Textarea
          value={csvText}
          onChange={e => setCsvText(e.target.value)}
          placeholder="Response ID,Combination,Attribute 1,…"
          className="min-h-28 font-mono text-xs"
        />
      </div>
    </AgencyDialog>
  );
}
