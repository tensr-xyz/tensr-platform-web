'use client';

import { ReactNode, useEffect, useState } from 'react';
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
import {
  AdvancedOptionsDisclosure,
  FormSectionLabel,
} from '@/components/molecules/analysis-dialog';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/molecules/dialog';
import { apiClient } from '@/lib/api-client';
import {
  CHOICE_VARIABLE_GROUPS,
  choiceVariablesBody,
  choiceVariablesProblem,
  maxdiffAnalyzeBody,
  maxdiffDialogColumns,
  maxdiffMappingProblem,
  conjointAnalyzeBody,
  conjointMappingProblem,
  rolesFromSavedChoiceBody,
  suggestChoiceRoles,
  suggestConjointRoles,
  suggestMaxdiffRoles,
  wideCbcLayout,
  type ChoiceRole,
  type ChoiceVariableKey,
} from '@/lib/choice-roles';
import { saveChoiceVariables } from '@/lib/dataset-data-ops';
import { getAccessToken } from '@/utils/auth';
import { useAnalysisSetupStore } from '@/stores/analysis-setup-store';
import { openAnalysisResultTab } from '@/lib/open-analysis-result-tab';
import { WORKSPACE_DATASET_REQUIRED } from '@/lib/workspace-dataset';
import { adoptDerivedDataset } from '@/lib/adopt-derived-dataset';
import { useWorkspaceDataset } from '@/hooks/use-workspace-dataset';

type Mode = 'cbc' | 'maxdiff';

type Attribute = { name: string; levels: string };

const ROLES: ChoiceRole[] = [
  'ignore',
  'respondent',
  'task',
  'alternative',
  'chosen',
  'best',
  'worst',
  'shown',
  'weight',
  'attribute',
  'price',
  'segment',
];

function downloadText(name: string, text: string, mime = 'text/csv') {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

type PreviewAlt = {
  label: string;
  item?: string;
  none?: boolean;
  attributes?: { name: string; level: string }[];
};

type PreviewTask = {
  task: number;
  version?: number;
  prompt?: string;
  alternatives: PreviewAlt[];
};

type QuestionnairePreview = {
  kind?: string;
  tasks?: PreviewTask[];
};

function useColumns() {
  const { datasetId, columns, schema, tabName } = useWorkspaceDataset();
  return { datasetId, columns, schema, tabName };
}

export function ChoiceModellingDialog({ children, mode }: { children: ReactNode; mode: Mode }) {
  const { datasetId, columns, schema, tabName } = useColumns();
  const roleColumns = schema?.length ? schema : columns;
  const initialBody = useAnalysisSetupStore(state => state.setupInitialBody);
  const [open, setOpen] = useState(false);
  const [savedOp, setSavedOp] = useState<string | undefined>();
  const [savedSets, setSavedSets] = useState<string[]>([]);
  const [pane, setPane] = useState<'design' | 'analyse'>('analyse');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [attributes, setAttributes] = useState<Attribute[]>([{ name: '', levels: '' }]);
  const [items, setItems] = useState('Price, Quality, Brand, Speed, Support');
  const [prohibited, setProhibited] = useState('');
  const [method, setMethod] = useState('balanced_overlap');
  const [tasks, setTasks] = useState('8');
  const [alts, setAlts] = useState(mode === 'maxdiff' ? '4' : '3');
  const [versions, setVersions] = useState('1');
  const [attrsPerTask, setAttrsPerTask] = useState('');
  const [noneOption, setNoneOption] = useState(false);
  const [designNote, setDesignNote] = useState('');
  const [csv, setCsv] = useState('');
  const [qualtrics, setQualtrics] = useState('');
  const [qualtricsQsf, setQualtricsQsf] = useState('');
  const [preview, setPreview] = useState<QuestionnairePreview | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [roles, setRoles] = useState<Record<string, ChoiceRole>>({});
  const [price, setPrice] = useState('');
  const [segment, setSegment] = useState('');
  const [estimate, setEstimate] = useState<
    | 'mnl'
    | 'utilities'
    | 'counting'
    | 'latent_class'
    | 'multiclass_hb'
    | 'covariates'
    | 'varying'
    | 'rank_ordered'
  >(mode === 'cbc' ? 'mnl' : 'counting');
  const individual = estimate === 'utilities' || estimate === 'multiclass_hb';
  const [classCount, setClassCount] = useState('2');
  const [rlhCutoff, setRlhCutoff] = useState('0.25');
  const [summary, setSummary] = useState('');
  const [saveKinds, setSaveKinds] = useState<ChoiceVariableKey[]>([]);
  const [kAlternatives, setKAlternatives] = useState('4');
  const [topItems, setTopItems] = useState('3');
  const [segments, setSegments] = useState('3');
  const [layout, setLayout] = useState<'long' | 'wide'>('long');
  const [wideLines, setWideLines] = useState('brand=b1, price=p1\nbrand=b2, price=p2');
  const [designRows, setDesignRows] = useState<Record<string, string>[]>([]);
  const [utilities, setUtilities] = useState<Record<string, number> | null>(null);
  const [products, setProducts] = useState('A: brand=West, price=2\nB: brand=North, price=4');
  const [sensitivity, setSensitivity] = useState('price=2, 3, 4');

  const suggestedRoles =
    mode === 'cbc'
      ? suggestConjointRoles(roleColumns)
      : mode === 'maxdiff'
        ? suggestMaxdiffRoles(roleColumns)
        : suggestChoiceRoles(roleColumns);
  const roleMap = Object.keys(roles).length ? roles : suggestedRoles;
  const listedColumns = mode === 'maxdiff' ? maxdiffDialogColumns(columns, roleMap) : columns;
  const columnLabel = (column: string) => {
    const hit = schema?.find(item => item.name === column);
    const label = hit?.label?.trim();
    return label || column;
  };

  useEffect(() => {
    if (!open || !initialBody) return;
    const saved = rolesFromSavedChoiceBody(initialBody);
    if (Object.keys(saved.roles).length) setRoles(saved.roles);
    if (saved.items) setItems(saved.items);
    if (saved.choiceModel === 'latent_class') setEstimate('latent_class');
    else if (saved.choiceModel === 'multiclass_hb') setEstimate('multiclass_hb');
    else if (saved.choiceModel === 'rank_ordered') setEstimate('rank_ordered');
    else if (
      saved.savedOp === 'conjoint_hb' ||
      saved.savedOp === 'maxdiff_hb' ||
      saved.individual
    ) {
      setEstimate('utilities');
    } else if (saved.savedOp === 'conjoint_mnl' || saved.savedOp === 'maxdiff_mnl') {
      setEstimate('mnl');
    } else if (saved.savedOp === 'maxdiff_count') {
      setEstimate('counting');
    }
    if (saved.nClasses) setClassCount(String(saved.nClasses));
    setSavedOp(saved.savedOp);
    setSavedSets(saved.setColumns);
  }, [open, initialBody]);

  const runDesign = async () => {
    if (!datasetId) throw new Error(WORKSPACE_DATASET_REQUIRED);
    if (mode === 'cbc') {
      const attrList = attributes
        .filter(item => item.name.trim())
        .map(item => ({
          name: item.name.trim(),
          levels: item.levels
            .split(',')
            .map(level => level.trim())
            .filter(Boolean),
        }));
      const perTask = Number(attrsPerTask);
      const payload = await apiClient.datasets.analyze.run(datasetId, 'cbc_design', {
        attributes: attrList,
        method,
        n_tasks: Number(tasks),
        n_alternatives: Number(alts),
        n_versions: Number(versions),
        none_option: noneOption,
        ...(Number.isFinite(perTask) && perTask >= 1 ? { attributes_per_task: perTask } : {}),
        prohibited: prohibited
          .split('\n')
          .map(line => line.trim())
          .filter(Boolean)
          .map(line =>
            Object.fromEntries(
              line.split(',').map(pair => {
                const [key, value] = pair.split('=').map(part => part.trim());
                return [key, value];
              })
            )
          ),
      });
      const raw = (payload.result || {}) as {
        csv?: string;
        qualtrics_csv?: string;
        qualtrics_qsf?: string;
        questionnaire_preview?: QuestionnairePreview;
        d_efficiency?: number;
        d_efficiency_note?: string;
        method?: string;
        attributes_per_task?: number;
        partial_profile?: boolean;
      };
      setCsv(raw.csv || '');
      setQualtrics(raw.qualtrics_csv || '');
      setQualtricsQsf(raw.qualtrics_qsf || '');
      setPreview(raw.questionnaire_preview || null);
      setShowPreview(true);
      const methodNote = raw.method ? `Method ${String(raw.method).replace(/_/g, ' ')}. ` : '';
      const partialNote =
        raw.partial_profile && raw.attributes_per_task
          ? `Partial profile: ${raw.attributes_per_task} attributes per task. `
          : '';
      setDesignNote(
        `${methodNote}${partialNote}${
          raw.d_efficiency == null
            ? raw.d_efficiency_note ||
              'Balances and overlaps, Numeric design, and Parameter standard errors are in the output.'
            : `D-efficiency ${raw.d_efficiency}. ${raw.d_efficiency_note || ''}`
        }`
      );
      openAnalysisResultTab({
        op: 'cbc_design',
        envelope: payload,
        parameters: { mode: 'cbc' },
        sourceDatasetId: datasetId,
        sourceTabName: tabName,
        activate: false,
      });
      return;
    }
    const payload = await apiClient.datasets.analyze.run(datasetId, 'maxdiff_design', {
      items: items
        .split(',')
        .map(item => item.trim())
        .filter(Boolean),
      n_sets: Number(tasks),
      set_size: Number(alts),
      n_versions: Number(versions),
    });
    const raw = (payload.result || {}) as {
      csv?: string;
      qualtrics_csv?: string;
      qualtrics_qsf?: string;
      questionnaire_preview?: QuestionnairePreview;
      design?: string;
      pair_balance?: { exact?: boolean };
    };
    setCsv(raw.csv || '');
    setQualtrics(raw.qualtrics_csv || '');
    setQualtricsQsf(raw.qualtrics_qsf || '');
    setPreview(raw.questionnaire_preview || null);
    setShowPreview(true);
    setDesignNote(
      raw.pair_balance?.exact
        ? 'Balanced incomplete block: every pair appears equally often.'
        : `Nearly balanced incomplete block (${raw.design || 'design'}).`
    );
    openAnalysisResultTab({
      op: 'maxdiff_design',
      envelope: payload,
      parameters: { mode: 'maxdiff' },
      sourceDatasetId: datasetId,
      sourceTabName: tabName,
      activate: false,
    });
  };

  const runAnalysis = async () => {
    if (!datasetId) throw new Error(WORKSPACE_DATASET_REQUIRED);
    const current = Object.keys(roles).length
      ? roles
      : mode === 'cbc'
        ? suggestConjointRoles(roleColumns)
        : mode === 'maxdiff'
          ? suggestMaxdiffRoles(roleColumns)
          : suggestChoiceRoles(roleColumns);
    const named = (role: ChoiceRole) =>
      Object.entries(current).find(([, value]) => value === role)?.[0];
    if (mode === 'maxdiff') {
      const problem = maxdiffMappingProblem(current, roleColumns);
      if (problem) throw new Error(problem);
      const choiceModel =
        estimate === 'latent_class'
          ? 'latent_class'
          : estimate === 'rank_ordered'
            ? 'rank_ordered'
            : estimate === 'multiclass_hb'
              ? 'multiclass_hb'
              : undefined;
      if ((estimate === 'covariates' || estimate === 'varying') && !segment) {
        throw new Error('Pick the covariate column');
      }
      const built = maxdiffAnalyzeBody({
        roles: current,
        columns,
        items: '',
        segment: named('segment') || segment,
        individual,
        savedOp:
          estimate === 'counting'
            ? 'maxdiff_count'
            : estimate === 'utilities' || estimate === 'multiclass_hb'
              ? 'maxdiff_hb'
              : estimate === 'mnl' ||
                  estimate === 'latent_class' ||
                  estimate === 'rank_ordered' ||
                  estimate === 'covariates'
                ? 'maxdiff_mnl'
                : undefined,
        savedSetColumns: savedSets,
        choiceModel,
        nClasses:
          estimate === 'latent_class' || estimate === 'multiclass_hb'
            ? Number(classCount) || 2
            : undefined,
        covariateColumn: estimate === 'covariates' ? segment : undefined,
      });
      const op = built.op;
      const parameters = built.body;
      const payload = await apiClient.datasets.analyze.run(datasetId, op, parameters);
      const raw = (payload.result || {}) as {
        method_note?: string;
        hb_note?: string;
        lead?: string;
        summary?: string;
        rank?: string[];
        item_labels?: Record<string, string>;
        preference_shares?: number[];
      };
      // One MaxDiff card, the same as chat. The dialog does not repeat a second summary.
      setSummary('');
      openAnalysisResultTab({
        op,
        envelope: payload,
        parameters,
        sourceDatasetId: datasetId,
        sourceTabName: tabName,
        activate: true,
      });
      return;
    }
    const op = individual ? 'conjoint_hb' : 'conjoint_mnl';
    const wideChoice = wideCbcLayout(roleColumns);
    if (op === 'conjoint_hb' && (layout === 'wide' || wideChoice)) {
      throw new Error('Individual utilities need long data, one row per alternative');
    }
    if (wideChoice && op === 'conjoint_mnl') {
      const problem = conjointMappingProblem(current, roleColumns);
      if (problem) throw new Error(problem);
      const parameters = conjointAnalyzeBody({
        roles: current,
        columns: roleColumns,
        priceAttribute: price || undefined,
        segment: segment || undefined,
      });
      const payload = await apiClient.datasets.analyze.run(datasetId, op, parameters);
      const raw = (payload.result || {}) as {
        method_note?: string;
        hb_note?: string;
        utilities?: Record<string, number>;
        attribute_importance?: { attribute: string; importance: number }[];
      };
      if (raw.utilities) setUtilities(raw.utilities);
      const importance = (raw.attribute_importance || [])
        .map(item => `${item.attribute} ${Number(item.importance).toFixed(1)}%`)
        .join(', ');
      setSummary(raw.hb_note || raw.method_note || importance);
      openAnalysisResultTab({
        op,
        envelope: payload,
        parameters,
        sourceDatasetId: datasetId,
        sourceTabName: tabName,
        activate: false,
      });
      return;
    }
    const wideAlternatives =
      layout === 'wide'
        ? wideLines
            .split('\n')
            .map(line => line.trim())
            .filter(Boolean)
            .map(line =>
              Object.fromEntries(
                line.split(',').map(pair => {
                  const [key, value] = pair.split('=').map(part => part?.trim() || '');
                  return [key, value];
                })
              )
            )
        : [];
    const attributeColumns =
      layout === 'wide'
        ? Object.keys(wideAlternatives[0] || {})
        : Object.entries(current)
            .filter(([, role]) => role === 'attribute')
            .map(([column]) => column);
    if (!named('chosen') || !named('task') || !attributeColumns.length) {
      throw new Error('Mark chosen, task, and at least one attribute');
    }
    const parameters: Record<string, unknown> =
      op === 'conjoint_hb'
        ? {
            chosen_column: named('chosen'),
            task_column: named('task'),
            respondent_column: named('respondent') || 'respondent',
            attribute_columns: attributeColumns,
          }
        : {
            chosen_column: layout === 'wide' ? 'chosen' : named('chosen'),
            profile_id_column: layout === 'wide' ? 'task_key' : named('task'),
            attribute_columns: attributeColumns,
            price_attribute: price || undefined,
            segment_column: segment || undefined,
            respondent_column: named('respondent'),
            wide_map: wideAlternatives.length
              ? {
                  respondent: named('respondent'),
                  task: named('task'),
                  chosen: named('chosen'),
                  alternatives: wideAlternatives,
                }
              : undefined,
            design_rows: designRows.length ? designRows : undefined,
            join_on: designRows.length ? ['version', 'task', 'alternative'] : undefined,
          };
    const payload = await apiClient.datasets.analyze.run(datasetId, op, parameters);
    const raw = (payload.result || {}) as {
      method_note?: string;
      hb_note?: string;
      utilities?: Record<string, number>;
      attribute_importance?: { attribute: string; importance: number }[];
    };
    if (raw.utilities) setUtilities(raw.utilities);
    const importance = (raw.attribute_importance || [])
      .map(item => `${item.attribute} ${Number(item.importance).toFixed(1)}%`)
      .join(', ');
    setSummary(raw.hb_note || raw.method_note || importance);
    openAnalysisResultTab({
      op,
      envelope: payload,
      parameters,
      sourceDatasetId: datasetId,
      sourceTabName: tabName,
      activate: false,
    });
  };

  const runSaveVariables = async () => {
    if (!datasetId) throw new Error(WORKSPACE_DATASET_REQUIRED);
    const current = Object.keys(roles).length
      ? roles
      : mode === 'cbc'
        ? suggestConjointRoles(roleColumns)
        : mode === 'maxdiff'
          ? suggestMaxdiffRoles(roleColumns)
          : suggestChoiceRoles(roleColumns);
    const segmentCount = Number(segments);
    const problem = choiceVariablesProblem({
      mode,
      roles: current,
      kinds: saveKinds,
      segments: segmentCount,
      topItems: Number(topItems),
    });
    if (problem) throw new Error(problem);
    const result = await saveChoiceVariables(
      datasetId,
      choiceVariablesBody({
        mode,
        roles: current,
        columns,
        kinds: saveKinds,
        savedSetColumns: savedSets,
        kAlternatives: Number(kAlternatives) || undefined,
        topItems: Number(topItems) || undefined,
        segments: segmentCount,
        rlhCutoff: Number(rlhCutoff),
      }),
      getAccessToken()
    );
    adoptDerivedDataset(result);
    const count = result.saved_variables?.length ?? 0;
    const blank = result.choice_summary?.n_rows_blank ?? 0;
    const classes = (result.choice_summary?.classes ?? [])
      .map(item => `${item.class} ${(item.share * 100).toFixed(0)}%`)
      .join(', ');
    setSummary(
      [
        `Saved ${count} new variable${count === 1 ? '' : 's'} to a copy of the file.`,
        blank ? `${blank} rows were left blank because the model could not use those people.` : '',
        classes ? `Segments: ${classes}.` : '',
      ]
        .filter(Boolean)
        .join(' ')
    );
  };

  const runSimulator = async () => {
    if (!datasetId) throw new Error(WORKSPACE_DATASET_REQUIRED);
    if (!utilities) throw new Error('Run the conjoint first');
    const profiles = products
      .split('\n')
      .map(line => line.trim())
      .filter(Boolean)
      .map(line => {
        const [name, rest] = line.split(':');
        const levels = Object.fromEntries(
          (rest || '')
            .split(',')
            .map(pair => pair.trim())
            .filter(Boolean)
            .map(pair => {
              const [key, value] = pair.split('=').map(part => part.trim());
              return [key, value];
            })
        );
        return { name: (name || 'Product').trim(), levels };
      });
    const [attribute, levelList] = sensitivity.split('=');
    const parameters = {
      utilities,
      profiles,
      sensitivity: {
        attribute: attribute.trim(),
        levels: (levelList || '')
          .split(',')
          .map(level => level.trim())
          .filter(Boolean),
        product_index: 0,
      },
    };
    const payload = await apiClient.datasets.analyze.run(datasetId, 'choice_simulator', parameters);
    const raw = (payload.result || {}) as { names?: string[]; shares?: number[] };
    const line = (raw.names || [])
      .map((name, index) => `${name} ${(((raw.shares || [])[index] || 0) * 100).toFixed(1)}%`)
      .join(', ');
    setSummary(line || 'Simulator returned no shares');
    openAnalysisResultTab({
      op: 'choice_simulator',
      envelope: payload,
      parameters,
      sourceDatasetId: datasetId,
      sourceTabName: tabName,
      activate: false,
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>{mode === 'cbc' ? 'Conjoint' : 'MaxDiff'}</DialogTitle>
        </DialogHeader>
        <div className="flex gap-2">
          <Button
            type="button"
            variant={pane === 'design' ? 'default' : 'outline'}
            onClick={() => setPane('design')}
          >
            Design
          </Button>
          <Button
            type="button"
            variant={pane === 'analyse' ? 'default' : 'outline'}
            onClick={() => setPane('analyse')}
          >
            Analyse
          </Button>
        </div>
        {pane === 'design' ? (
          <div className="space-y-3 text-sm">
            <p className="text-muted-foreground">
              Export a long CSV and a Qualtrics-wide CSV. Tensr does not host the survey.
            </p>
            {mode === 'cbc' ? (
              <>
                {attributes.map((attribute, index) => (
                  <div key={index} className="flex gap-2">
                    <Input
                      value={attribute.name}
                      placeholder="Attribute"
                      onChange={event =>
                        setAttributes(current =>
                          current.map((item, itemIndex) =>
                            itemIndex === index ? { ...item, name: event.target.value } : item
                          )
                        )
                      }
                    />
                    <Input
                      value={attribute.levels}
                      placeholder="Levels, comma separated"
                      onChange={event =>
                        setAttributes(current =>
                          current.map((item, itemIndex) =>
                            itemIndex === index ? { ...item, levels: event.target.value } : item
                          )
                        )
                      }
                    />
                  </div>
                ))}
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setAttributes(current => [...current, { name: '', levels: '' }])}
                >
                  Add attribute
                </Button>
                <Label>Prohibited combinations, one per line as brand=West, price=4</Label>
                <textarea
                  className="border-input bg-background min-h-16 w-full rounded-md border px-3 py-2 text-sm"
                  value={prohibited}
                  onChange={event => setProhibited(event.target.value)}
                />
                <Label>Method</Label>
                <Select value={method} onValueChange={setMethod}>
                  <SelectTrigger className="w-full text-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="balanced_overlap">Balanced overlap</SelectItem>
                    <SelectItem value="shortcut">Shortcut</SelectItem>
                    <SelectItem value="orthogonal">Orthogonal</SelectItem>
                    <SelectItem value="random">Random</SelectItem>
                  </SelectContent>
                </Select>
                <Label>
                  Attributes per task (partial profile)
                  <Input
                    className="mt-1"
                    type="number"
                    min={1}
                    placeholder="Leave blank for full profile"
                    value={attrsPerTask}
                    onChange={event => setAttrsPerTask(event.target.value)}
                  />
                </Label>
                <label className="flex items-center gap-2">
                  <Checkbox
                    checked={noneOption}
                    onCheckedChange={value => setNoneOption(value === true)}
                  />
                  None option
                </label>
              </>
            ) : (
              <>
                <Label>Items, comma separated</Label>
                <Input value={items} onChange={event => setItems(event.target.value)} />
              </>
            )}
            <div className="flex gap-2">
              <Label className="flex-1">
                Tasks
                <Input value={tasks} onChange={event => setTasks(event.target.value)} />
              </Label>
              <Label className="flex-1">
                Alternatives
                <Input value={alts} onChange={event => setAlts(event.target.value)} />
              </Label>
              <Label className="flex-1">
                Versions
                <Input value={versions} onChange={event => setVersions(event.target.value)} />
              </Label>
            </div>
            {designNote ? <p className="text-xs text-muted-foreground">{designNote}</p> : null}
            {preview?.tasks?.length ? (
              <div className="space-y-2" data-testid="choice-questionnaire-preview">
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant={showPreview ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setShowPreview(current => !current)}
                  >
                    Preview questionnaire
                  </Button>
                  <span className="text-xs text-muted-foreground">
                    Task 1 with its alternatives, as a respondent would see them.
                  </span>
                </div>
                {showPreview ? (
                  <div className="choice-questionnaire-preview rounded-md border border-border bg-muted/40 p-3">
                    {(() => {
                      const taskOne =
                        preview.tasks.find(task => Number(task.task) === 1) || preview.tasks[0];
                      if (!taskOne) return null;
                      return (
                        <>
                          <p className="text-sm font-medium text-foreground">
                            Task {taskOne.task}
                            {taskOne.prompt ? ` · ${taskOne.prompt}` : ''}
                          </p>
                          <ul className="mt-2 space-y-2">
                            {taskOne.alternatives.map((alt, index) => (
                              <li
                                key={`${alt.label}-${index}`}
                                className="rounded-md border border-border bg-background px-3 py-2 text-sm"
                                data-testid="choice-preview-alternative"
                              >
                                <p className="font-medium">{alt.label}</p>
                                {alt.attributes?.length ? (
                                  <p className="text-muted-foreground">
                                    {alt.attributes
                                      .map(pair => `${pair.name}: ${pair.level}`)
                                      .join(' · ')}
                                  </p>
                                ) : alt.item ? (
                                  <p className="text-muted-foreground">{alt.item}</p>
                                ) : null}
                              </li>
                            ))}
                          </ul>
                        </>
                      );
                    })()}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : (
          <div className="space-y-2 text-sm">
            <p className="text-muted-foreground">
              {mode === 'cbc'
                ? 'Long choice data: mark respondent, task, and chosen. Attribute columns are the levels. Wide files list each alternative as brand=column, price=column. A design CSV joins on version, task, and alternative.'
                : 'Mark the best and worst columns. Set columns are the alternatives shown together. Item codes are read from those columns.'}
            </p>
            <FormSectionLabel>Required</FormSectionLabel>
            <Label>
              Method
              <Select
                value={estimate}
                onValueChange={value =>
                  setEstimate(
                    value as
                      | 'mnl'
                      | 'utilities'
                      | 'counting'
                      | 'latent_class'
                      | 'multiclass_hb'
                      | 'covariates'
                      | 'varying'
                      | 'rank_ordered'
                  )
                }
              >
                <SelectTrigger className="mt-1 w-full text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {mode === 'cbc' ? (
                    <>
                      <SelectItem value="mnl">MNL</SelectItem>
                      <SelectItem value="utilities">Individual utilities</SelectItem>
                      <SelectItem value="latent_class">Latent class</SelectItem>
                      <SelectItem value="multiclass_hb">Several segments</SelectItem>
                      <SelectItem value="varying">Varying coefficients</SelectItem>
                    </>
                  ) : (
                    <>
                      <SelectItem value="counting">Counting</SelectItem>
                      <SelectItem value="mnl">MNL</SelectItem>
                      <SelectItem value="utilities">Individual utilities</SelectItem>
                      <SelectItem value="latent_class">Latent class</SelectItem>
                      <SelectItem value="multiclass_hb">Several segments</SelectItem>
                      <SelectItem value="covariates">Covariates</SelectItem>
                      <SelectItem value="rank_ordered">Rank-ordered logit</SelectItem>
                    </>
                  )}
                </SelectContent>
              </Select>
            </Label>
            {estimate === 'latent_class' || estimate === 'multiclass_hb' ? (
              <Label>
                Number of segments
                <Input
                  className="mt-1"
                  inputMode="numeric"
                  value={classCount}
                  onChange={event => setClassCount(event.target.value)}
                />
              </Label>
            ) : null}
            <ul className="max-h-72 space-y-2 overflow-auto">
              {listedColumns.map(column => (
                <li key={column} className="flex items-start gap-2">
                  <span className="min-w-0 flex-1 whitespace-normal break-words text-xs leading-snug">
                    {columnLabel(column)}
                  </span>
                  <Select
                    value={roleMap[column] || 'attribute'}
                    onValueChange={value =>
                      setRoles(current => ({
                        ...(Object.keys(current).length ? current : roleMap),
                        [column]: value as ChoiceRole,
                      }))
                    }
                  >
                    <SelectTrigger className="h-7 w-36 text-xs" aria-label={`Role for ${column}`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ROLES.map(role => (
                        <SelectItem key={role} value={role}>
                          {role}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </li>
              ))}
            </ul>
            {mode === 'cbc' &&
            pane === 'analyse' &&
            conjointMappingProblem(roleMap, roleColumns) ? (
              <p className="text-xs text-muted-foreground">
                {conjointMappingProblem(roleMap, roleColumns)}
              </p>
            ) : null}
            {mode === 'maxdiff' &&
            pane === 'analyse' &&
            maxdiffMappingProblem(roleMap, roleColumns) ? (
              <p className="text-xs text-muted-foreground">
                {maxdiffMappingProblem(roleMap, roleColumns)}
              </p>
            ) : null}
            <p className="rounded-md bg-muted/60 px-2.5 py-1.5 text-[11px] leading-snug text-muted-foreground">
              <span className="font-medium text-foreground">Defaults. </span>
              {mode === 'cbc' ? `method ${estimate}, layout ${layout}` : `method ${estimate}`}
            </p>
            <AdvancedOptionsDisclosure>
              {mode === 'cbc' ? (
                <Select value={layout} onValueChange={value => setLayout(value as 'long' | 'wide')}>
                  <SelectTrigger className="w-full text-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="long">Long format</SelectItem>
                    <SelectItem value="wide">Wide format</SelectItem>
                  </SelectContent>
                </Select>
              ) : null}
              {mode === 'cbc' && layout === 'wide' ? (
                <Label>
                  Alternatives, one per line
                  <textarea
                    className="border-input bg-background min-h-16 w-full rounded-md border px-3 py-2 text-sm"
                    value={wideLines}
                    onChange={event => setWideLines(event.target.value)}
                  />
                </Label>
              ) : null}
              {mode === 'cbc' ? (
                <Label>
                  Design file to join
                  <Input
                    type="file"
                    accept=".csv,text/csv"
                    onChange={event => {
                      const file = event.target.files?.[0];
                      if (!file) return;
                      void file.text().then(text => {
                        const [header, ...lines] = text.trim().split(/\r?\n/);
                        const names = header.split(',').map(name => name.trim());
                        setDesignRows(
                          lines.filter(Boolean).map(line => {
                            const cells = line.split(',');
                            return Object.fromEntries(
                              names.map((name, index) => [name, (cells[index] || '').trim()])
                            );
                          })
                        );
                      });
                    }}
                  />
                </Label>
              ) : null}
              {mode === 'cbc' ? (
                <Label>
                  Price attribute for willingness to pay
                  <Select
                    value={price || '__none__'}
                    onValueChange={value => setPrice(value === '__none__' ? '' : value)}
                  >
                    <SelectTrigger className="mt-1">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">None</SelectItem>
                      {columns.map(column => (
                        <SelectItem key={column} value={column}>
                          {column}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Label>
              ) : null}
              <Label>
                Segment by
                <Select
                  value={segment || '__none__'}
                  onValueChange={value => setSegment(value === '__none__' ? '' : value)}
                >
                  <SelectTrigger className="mt-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">None</SelectItem>
                    {columns.map(column => (
                      <SelectItem key={column} value={column}>
                        {column}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Label>
            </AdvancedOptionsDisclosure>
            <FormSectionLabel>Report output</FormSectionLabel>
            <p className="text-xs text-muted-foreground">
              APA tables and charts follow the workspace report settings.
            </p>
            {mode === 'cbc' && utilities ? (
              <div className="space-y-2">
                <Label>
                  Products, one per line as Name: brand=West, price=2
                  <textarea
                    className="border-input bg-background min-h-16 w-full rounded-md border px-3 py-2 text-sm"
                    value={products}
                    onChange={event => setProducts(event.target.value)}
                  />
                </Label>
                <Label>
                  Sensitivity on the first product
                  <Input
                    value={sensitivity}
                    onChange={event => setSensitivity(event.target.value)}
                  />
                </Label>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() =>
                    void runSimulator().catch(err =>
                      setError(err instanceof Error ? err.message : 'Simulator failed')
                    )
                  }
                >
                  Share of preference
                </Button>
              </div>
            ) : null}
            {individual ? (
              <div className="space-y-2" data-testid="save-choice-variables">
                <FormSectionLabel>Save as variables</FormSectionLabel>
                <p className="text-xs text-muted-foreground">
                  Adds new variables to a copy of the file. Each person&apos;s value repeats on
                  their rows. People the model could not use stay blank.
                </p>
                <div className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
                  {CHOICE_VARIABLE_GROUPS.filter(
                    group => !group.itemsOnly || mode === 'maxdiff'
                  ).map(group => (
                    <div key={group.title} className="space-y-1.5">
                      <p className="text-xs font-medium text-muted-foreground">{group.title}</p>
                      {group.options.map(option => (
                        <label
                          key={option.value}
                          className="flex cursor-pointer items-center gap-2 text-sm"
                        >
                          <Checkbox
                            checked={saveKinds.includes(option.value)}
                            onCheckedChange={checked =>
                              setSaveKinds(current =>
                                checked
                                  ? [...current.filter(key => key !== option.value), option.value]
                                  : current.filter(key => key !== option.value)
                              )
                            }
                          />
                          {option.label}
                        </label>
                      ))}
                      {group.title === 'Preference shares' &&
                      saveKinds.includes('preference_shares_k') ? (
                        <Label className="flex items-center gap-2 text-sm font-normal text-muted-foreground">
                          Alternatives shown together
                          <Input
                            className="h-8 w-16"
                            inputMode="numeric"
                            value={kAlternatives}
                            onChange={event => setKAlternatives(event.target.value)}
                          />
                        </Label>
                      ) : null}
                      {group.title === 'Top items for reach (TURF)' &&
                      saveKinds.includes('top_items') ? (
                        <Label className="flex items-center gap-2 text-sm font-normal text-muted-foreground">
                          Items to flag per person
                          <Input
                            className="h-8 w-16"
                            inputMode="numeric"
                            value={topItems}
                            onChange={event => setTopItems(event.target.value)}
                          />
                        </Label>
                      ) : null}
                      {group.title === 'How well it fits each person' &&
                      saveKinds.includes('rlh') ? (
                        <Label className="flex items-center gap-2 text-sm font-normal text-muted-foreground">
                          Root likelihood cutoff
                          <Input
                            className="h-8 w-16"
                            inputMode="decimal"
                            value={rlhCutoff}
                            onChange={event => setRlhCutoff(event.target.value)}
                          />
                        </Label>
                      ) : null}
                      {group.title === 'Segments from choices' &&
                      (saveKinds.includes('class_membership') ||
                        saveKinds.includes('class_probabilities')) ? (
                        <Label className="flex items-center gap-2 text-sm font-normal text-muted-foreground">
                          Number of segments
                          <Input
                            className="h-8 w-16"
                            inputMode="numeric"
                            value={segments}
                            onChange={event => setSegments(event.target.value)}
                          />
                        </Label>
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
            {summary ? <p className="text-xs text-muted-foreground">{summary}</p> : null}
          </div>
        )}
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        <DialogFooter>
          {csv ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => downloadText(`${mode}-design.csv`, csv)}
            >
              Download long CSV
            </Button>
          ) : null}
          {qualtrics ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => downloadText(`${mode}-qualtrics.csv`, qualtrics)}
            >
              Download Qualtrics CSV
            </Button>
          ) : null}
          {qualtricsQsf ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => downloadText(`${mode}-design.qsf`, qualtricsQsf, 'application/json')}
            >
              Download Qualtrics (.qsf)
            </Button>
          ) : null}
          {pane === 'analyse' && individual ? (
            <Button
              type="button"
              variant="outline"
              disabled={busy || !saveKinds.length}
              onClick={() => {
                setBusy(true);
                setError(null);
                void runSaveVariables()
                  .catch(err =>
                    setError(err instanceof Error ? err.message : 'Could not save variables')
                  )
                  .finally(() => setBusy(false));
              }}
            >
              Save variables
            </Button>
          ) : null}
          <Button
            disabled={
              busy ||
              (pane === 'analyse' &&
                (() => {
                  const current = Object.keys(roles).length ? roles : roleMap;
                  const has = (role: ChoiceRole) => Object.values(current).includes(role);
                  return mode === 'maxdiff'
                    ? Boolean(maxdiffMappingProblem(current, roleColumns))
                    : Boolean(conjointMappingProblem(current, roleColumns));
                })())
            }
            onClick={() => {
              setBusy(true);
              setError(null);
              void (pane === 'design' ? runDesign() : runAnalysis())
                .catch(err => setError(err instanceof Error ? err.message : 'Choice model failed'))
                .finally(() => setBusy(false));
            }}
          >
            {pane === 'design' ? 'Generate design' : 'Run'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
