'use client';
import { Loader } from '@/components/molecules/loading';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { ChoiceSelect } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { ClientAppView } from '@/components/flow/client-app-view';
import { ensureMe, useProjectOutputs, type ProjectOutputFile } from '@/hooks/api/use-project-data';
import { flowJson } from '@/lib/flow-api';
import { outputPickerOptions, type ColumnName } from '@/lib/client-app-outputs';
import {
  WIDGET_LIBRARY,
  appBasePath,
  browserIssues,
  controlFromQuestion,
  issueSummary,
  issuesByWidget,
  linkOutputFilter,
  newWidget,
  questionLinks,
  relinkControl,
  usableQuestions,
  widgetName,
  widgetTypeLabel,
  type AppIssue,
  type AppWidget,
  type AppWidgetType,
  type ClientApp,
  type GroupDataFilter,
  type LoginGroup,
  type WidgetTimings,
} from '@/lib/client-apps';

type ColumnChoice = {
  column: string;
  label: string;
  options: { value: string; label: string }[];
};

/** Where an output's controls are not linked to any data column. */
const NO_COLUMN = '__none__';

type Share = { id: string; token: string; kind: string; app_id?: string | null };
type Person = { user_id: string; name: string };
type Panel = 'widget' | 'app' | 'style' | 'logins';

function linkFor(token: string): string {
  return typeof window === 'undefined' ? '' : `${window.location.origin}/s/${token}`;
}

function accessLabel(app: ClientApp): string {
  return app.access === 'signed_in' ? 'signed-in only' : 'public';
}

function parseChoices(text: string): string[] {
  return text
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean);
}

function WidgetFields({
  widget,
  outputs,
  controls,
  columns,
  questions,
  takenNames,
  onPick,
  onChange,
}: {
  widget: AppWidget;
  outputs: { value: string; label: string }[];
  /** Labels of the controls in this app: each can narrow an output. */
  controls: string[];
  columns: ColumnChoice[];
  /** Questions in the file a control can be built from. */
  questions: ColumnChoice[];
  /** Names of the other controls, so a new one never repeats a name. */
  takenNames: string[];
  /** The owner picked a saved output for an Output widget. */
  onPick: (runId: string) => void;
  onChange: (patch: Partial<AppWidget>) => void;
}) {
  const label = (
    <div className="capps-field">
      <span>Label</span>
      <Input
        aria-label="Label"
        value={widget.label}
        onChange={event => onChange({ label: event.target.value })}
      />
    </div>
  );
  switch (widget.type) {
    case 'heading':
    case 'text':
    case 'callout':
    case 'kpi':
      return (
        <>
          <div className="capps-field">
            <span>{widget.type === 'kpi' ? 'Number' : 'Words'}</span>
            <Textarea
              aria-label="Words"
              rows={widget.type === 'text' ? 5 : 2}
              value={widget.content || ''}
              onChange={event => onChange({ content: event.target.value })}
            />
            <small>Write a control&apos;s label in double curly brackets to show its answer.</small>
          </div>
          {widget.type === 'heading' ? (
            <div className="capps-field">
              <span>Size</span>
              <Segmented
                className="capps-seg"
                aria-label="Heading size"
                value={String(widget.level || 2)}
                onValueChange={value => onChange({ level: Number(value) })}
                options={[
                  { value: '1', label: 'Large' },
                  { value: '2', label: 'Medium' },
                  { value: '3', label: 'Small' },
                ]}
              />
            </div>
          ) : null}
          {widget.type === 'callout' ? (
            <div className="capps-field">
              <span>Style</span>
              <Segmented
                className="capps-seg"
                aria-label="Callout style"
                value={widget.tone || 'info'}
                onValueChange={tone => onChange({ tone })}
                options={[
                  { value: 'info', label: 'Note' },
                  { value: 'success', label: 'Good news' },
                  { value: 'warning', label: 'Careful' },
                ]}
              />
            </div>
          ) : null}
          {widget.type === 'kpi' ? (
            <div className="capps-field">
              <span>Caption</span>
              <Input
                aria-label="Caption"
                value={widget.caption || ''}
                onChange={event => onChange({ caption: event.target.value })}
              />
            </div>
          ) : null}
        </>
      );
    case 'image':
      return (
        <>
          <div className="capps-field">
            <span>Picture address</span>
            <Input
              aria-label="Picture address"
              placeholder="https://"
              value={widget.url || ''}
              onChange={event => onChange({ url: event.target.value })}
            />
          </div>
          <div className="capps-field">
            <span>Description for screen readers</span>
            <Input
              aria-label="Description"
              value={widget.alt || ''}
              onChange={event => onChange({ alt: event.target.value })}
            />
          </div>
        </>
      );
    case 'control':
      return (
        <>
          {questions.length ? (
            <div className="capps-field">
              <span>Question</span>
              <ChoiceSelect
                aria-label="Question"
                value={widget.column || NO_COLUMN}
                onValueChange={column => {
                  const question = questions.find(item => item.column === column);
                  if (question) {
                    onChange(controlFromQuestion(widget, question, takenNames));
                  } else {
                    onChange({ column: undefined, option_labels: {} });
                  }
                }}
                options={[
                  ...questions.map(item => ({ value: item.column, label: item.label })),
                  { value: NO_COLUMN, label: 'My own choices' },
                ]}
              />
              <small>Readers pick an answer to this question. The answers fill in for you.</small>
            </div>
          ) : null}
          <div className="capps-field">
            <span>Label</span>
            <Input
              aria-label="Label"
              value={widget.variable || ''}
              onChange={event =>
                onChange({ variable: event.target.value, label: event.target.value })
              }
            />
          </div>
          <div className="capps-field">
            <span>Kind</span>
            <ChoiceSelect
              aria-label="Control kind"
              value={widget.control || 'select'}
              onValueChange={value => onChange({ control: value as AppWidget['control'] })}
              options={[
                { value: 'select', label: 'Drop-down' },
                { value: 'buttons', label: 'Buttons' },
                { value: 'checkbox', label: 'Tick box' },
                { value: 'text', label: 'Text entry' },
                { value: 'number', label: 'Number entry' },
              ]}
            />
          </div>
          {(widget.control === 'select' || widget.control === 'buttons') && !widget.column ? (
            <div className="capps-field">
              <span>Choices, one per line</span>
              <Textarea
                aria-label="Choices"
                rows={4}
                value={(widget.options || []).join('\n')}
                onChange={event => {
                  const options = parseChoices(event.target.value);
                  onChange({
                    options,
                    default: options.includes(String(widget.default))
                      ? widget.default
                      : options[0] || '',
                  });
                }}
              />
            </div>
          ) : null}
        </>
      );
    case 'output':
      return (
        <div className="capps-field">
          <span>Output</span>
          <ChoiceSelect
            aria-label="Output"
            placeholder="Pick a saved output"
            value={widget.run_id || ''}
            options={
              !widget.run_id || outputs.some(item => item.value === widget.run_id)
                ? outputs
                : [{ value: widget.run_id, label: widget.label || 'Saved output' }, ...outputs]
            }
            onValueChange={onPick}
          />
          <small>Shows the table or chart exactly as it is in your Outputs.</small>
          {controls.length ? (
            <div className="capps-narrow" aria-label="Narrow by controls">
              <span className="capps-eyebrow">Narrow by controls</span>
              {controls.map(name => {
                const link = (widget.filter_by || []).find(row => row.variable === name);
                return (
                  <div key={name} className="capps-narrow-row">
                    <span>{name}</span>
                    <ChoiceSelect
                      aria-label={`Narrow by ${name}`}
                      value={link?.column || NO_COLUMN}
                      onValueChange={column =>
                        onChange(
                          linkOutputFilter(widget, name, column === NO_COLUMN ? null : column)
                        )
                      }
                      options={[
                        { value: NO_COLUMN, label: 'Do not narrow' },
                        ...columns.map(choice => ({ value: choice.column, label: choice.label })),
                      ]}
                    />
                  </div>
                );
              })}
              <small>
                When a reader picks an answer, the numbers are worked out again for those
                respondents. The preview here shows the saved output.
              </small>
            </div>
          ) : (
            <small>Add a control to let readers narrow this output.</small>
          )}
        </div>
      );
    default:
      return (
        <>
          {label}
          <div className="capps-field">
            <span>HTML</span>
            <Textarea
              aria-label="HTML"
              className="capps-code"
              rows={6}
              spellCheck={false}
              value={widget.html || ''}
              onChange={event => onChange({ html: event.target.value })}
            />
          </div>
          <div className="capps-field">
            <span>JavaScript</span>
            <Textarea
              aria-label="JavaScript"
              className="capps-code"
              rows={6}
              spellCheck={false}
              value={widget.js || ''}
              onChange={event => onChange({ js: event.target.value })}
            />
            <small>
              Read an answer with Tensr.get(&quot;Label&quot;), set one with
              Tensr.set(&quot;Label&quot;, value). The code runs in its own sandbox.
            </small>
          </div>
        </>
      );
  }
}

function GroupDataLimits({
  group,
  columns,
  onChange,
}: {
  group: LoginGroup;
  columns: ColumnChoice[];
  onChange: (filters: GroupDataFilter[]) => void;
}) {
  const filters = group.data_filters || [];
  const used = new Set(filters.map(row => row.column));
  const free = columns.filter(choice => !used.has(choice.column));
  const patch = (index: number, next: GroupDataFilter) =>
    onChange(filters.map((row, i) => (i === index ? next : row)));
  return (
    <div className="capps-limits" aria-label={`Respondents ${group.label} sees`}>
      <span className="capps-eyebrow">Respondents they see</span>
      {filters.length ? null : (
        <small>
          Everyone in the data. Limit this group to some respondents and every output in the app is
          worked out from them only.
        </small>
      )}
      {filters.map((row, index) => {
        const choice = columns.find(item => item.column === row.column);
        return (
          <div key={row.column} className="capps-limit-row">
            <ChoiceSelect
              aria-label="Question to limit by"
              value={row.column}
              onValueChange={column => patch(index, { column, values: [] })}
              options={columns.map(item => ({ value: item.column, label: item.label }))}
            />
            {choice?.options.length ? (
              <div className="capps-groups">
                {choice.options.map(option => (
                  <label key={option.value} className="capps-check">
                    <Checkbox
                      checked={row.values.includes(option.value)}
                      onCheckedChange={checked =>
                        patch(index, {
                          ...row,
                          values: checked
                            ? [...row.values, option.value]
                            : row.values.filter(value => value !== option.value),
                        })
                      }
                    />
                    <span>{option.label}</span>
                  </label>
                ))}
              </div>
            ) : (
              <Textarea
                aria-label="Answers they can see, one per line"
                rows={3}
                value={row.values.join('\n')}
                onChange={event =>
                  patch(index, { ...row, values: parseChoices(event.target.value) })
                }
              />
            )}
            <Button
              type="button"
              className="flow-btn"
              onClick={() => onChange(filters.filter((_, i) => i !== index))}
            >
              Remove limit
            </Button>
          </div>
        );
      })}
      {free.length ? (
        <Button
          type="button"
          className="flow-btn"
          onClick={() => onChange([...filters, { column: free[0].column, values: [] }])}
        >
          {filters.length ? 'Limit by another question' : 'Limit by a question'}
        </Button>
      ) : null}
      {filters.length ? (
        <small>Someone signed in who is in no limited group sees no numbers.</small>
      ) : null}
    </div>
  );
}

export function AppsScreen({
  projectId,
  projectName,
  files,
}: {
  projectId: string;
  projectName: string;
  files: ProjectOutputFile[];
}) {
  const queryClient = useQueryClient();
  const base = appBasePath(projectId);
  const [apps, setApps] = useState<ClientApp[] | null>(null);
  const [openId, setOpenId] = useState('');
  const [draft, setDraft] = useState<ClientApp | null>(null);
  const [selected, setSelected] = useState('');
  const [panel, setPanel] = useState<Panel>('widget');
  const [groups, setGroups] = useState<LoginGroup[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [shares, setShares] = useState<Share[]>([]);
  const [previewAs, setPreviewAs] = useState('everyone');
  const [timings, setTimings] = useState<WidgetTimings>({});
  const [runtimeErrors, setRuntimeErrors] = useState<Record<string, string>>({});
  const [serverIssues, setServerIssues] = useState<AppIssue[]>([]);
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [columnSets, setColumnSets] = useState<Record<string, ColumnChoice[]>>({});
  const columnSetsRef = useRef<Record<string, ColumnChoice[]>>({});
  const [note, setNote] = useState('');
  const [linkPassword, setLinkPassword] = useState('');
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draftRef = useRef<ClientApp | null>(null);

  const outputsQuery = useProjectOutputs(projectId, files);
  const savedRuns = useMemo(() => outputsQuery.data?.runs || [], [outputsQuery.data]);
  // Question labels per dataset, so output names read as questions and not variable names.
  const [datasetNames, setDatasetNames] = useState<Record<string, ColumnName[]>>({});
  const requestedNames = useRef(new Set<string>());
  useEffect(() => {
    for (const run of savedRuns) {
      const id = run.datasetId || '';
      if (!id || requestedNames.current.has(id)) continue;
      requestedNames.current.add(id);
      void flowJson<{ columns?: ColumnName[] }>(`/datasets/${encodeURIComponent(id)}/metadata`)
        .then(page => setDatasetNames(current => ({ ...current, [id]: page.columns || [] })))
        .catch(() => setDatasetNames(current => ({ ...current, [id]: [] })));
    }
  }, [savedRuns]);
  const [runs, setRuns] = useState<Record<string, Record<string, unknown>>>({});
  const [failedRuns, setFailedRuns] = useState<string[]>([]);
  const requestedRuns = useRef(new Set<string>());
  const usedRunIds = useMemo(
    () =>
      (draft?.widgets || [])
        .filter(widget => widget.type === 'output')
        .map(widget => widget.run_id || '')
        .filter(Boolean),
    [draft?.widgets]
  );
  const outputRows = useMemo(
    () =>
      outputPickerOptions(
        savedRuns.map(run => ({
          id: run.id,
          title: run.title,
          op: run.op,
          created_at: run.created_at,
          datasetId: run.datasetId,
          base: run.base,
          weighting: run.weighting,
        })),
        datasetNames,
        usedRunIds
      ),
    [savedRuns, datasetNames, usedRunIds]
  );
  const loadingRuns = useMemo(
    () => usedRunIds.filter(id => !(id in runs) && !failedRuns.includes(id)),
    [usedRunIds, runs, failedRuns]
  );

  const loadShares = useCallback(
    () =>
      flowJson<{ shares?: Share[] }>(`/api/projects/${projectId}/shares`)
        .then(page => setShares(page.shares || []))
        .catch(() => setShares([])),
    [projectId]
  );

  useEffect(() => {
    let live = true;
    setLoadError(false);
    void flowJson<{ apps?: ClientApp[] }>(base)
      .then(page => {
        if (!live) return;
        const rows = page.apps || [];
        setApps(rows);
        setOpenId(current => current || rows[0]?.id || '');
      })
      .catch(() => {
        if (!live) return;
        // A failed load is not an empty list: say so, and let the user try again.
        setLoadError(true);
        setApps([]);
      });
    void flowJson<{ groups?: LoginGroup[] }>(`/api/projects/${projectId}/login-groups`)
      .then(page => live && setGroups(page.groups || []))
      .catch(() => undefined);
    void loadShares();
    void ensureMe(queryClient)
      .then(async me => {
        const orgId = me.active_organization?.id || '';
        const [members, workspace] = await Promise.all([
          flowJson<{ members?: { user_id?: string }[] }>(`/api/projects/${projectId}/members`),
          orgId
            ? flowJson<{ members?: { user_id?: string; email?: string; display_name?: string }[] }>(
                `/api/organizations/${orgId}/members`
              ).catch(() => ({ members: [] }))
            : Promise.resolve({ members: [] }),
        ]);
        const byId = new Map((workspace.members || []).map(row => [row.user_id || '', row]));
        if (!live) return;
        setPeople(
          (members.members || [])
            .filter(row => row.user_id)
            .map(row => {
              const person = byId.get(row.user_id || '');
              return {
                user_id: row.user_id || '',
                name: person?.display_name || person?.email || 'Team member',
              };
            })
        );
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [base, projectId, queryClient, loadShares, reloadKey]);

  useEffect(() => {
    const found = apps?.find(row => row.id === openId) || null;
    setDraft(found);
    draftRef.current = found;
    setServerIssues(found?.diagnostics || []);
    setSelected(found?.widgets[0]?.id || '');
    setTimings({});
    setRuntimeErrors({});
    // Only a different app resets the draft; saving the same app must not.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openId, apps === null]);

  // Output widgets draw the saved output as it is in Outputs. Load each one once.
  useEffect(() => {
    for (const widget of draft?.widgets || []) {
      const id = widget.type === 'output' ? widget.run_id || '' : '';
      if (!id || requestedRuns.current.has(id)) continue;
      requestedRuns.current.add(id);
      void flowJson<Record<string, unknown>>(`/datasets/analysis-runs/${encodeURIComponent(id)}`)
        .then(run => setRuns(current => ({ ...current, [id]: { ...run, id } })))
        .catch(() => {
          requestedRuns.current.delete(id);
          setFailedRuns(current => (current.includes(id) ? current : [...current, id]));
        });
    }
  }, [draft?.widgets]);

  // Columns an output can be narrowed by, and a login group limited by, per dataset.
  const pickedWidget = draft?.widgets.find(widget => widget.id === selected) || null;
  const pickedDataset =
    panel === 'widget' && pickedWidget?.type === 'output'
      ? String(runs[pickedWidget.run_id || '']?.dataset_id || '')
      : '';
  const wantColumns = panel === 'logins' ? '' : pickedDataset;
  const needsColumns = panel === 'logins' || pickedWidget?.type === 'output';
  useEffect(() => {
    if (!needsColumns || wantColumns in columnSets) return;
    let live = true;
    const query = wantColumns ? `?dataset_id=${encodeURIComponent(wantColumns)}` : '';
    void flowJson<{ filters?: ColumnChoice[] }>(
      `/api/projects/${projectId}/shares/viewer-control-options${query}`
    )
      .then(page => {
        columnSetsRef.current = { ...columnSetsRef.current, [wantColumns]: page.filters || [] };
        if (live) setColumnSets(current => ({ ...current, [wantColumns]: page.filters || [] }));
      })
      .catch(() => live && setColumnSets(current => ({ ...current, [wantColumns]: [] })));
    return () => {
      live = false;
    };
  }, [needsColumns, wantColumns, columnSets, projectId]);
  const columns = columnSets[wantColumns] || [];

  const save = useCallback(
    (next: ClientApp) => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => {
        setSaving(true);
        setError('');
        void flowJson<{ app: ClientApp }>(`${base}/${next.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            title: next.title,
            access: next.access,
            css: next.css,
            js: next.js,
            widgets: next.widgets,
          }),
        })
          .then(page => {
            setServerIssues(page.app.diagnostics || []);
            setDraft(current =>
              current && current.id === page.app.id
                ? { ...current, graph: page.app.graph }
                : current
            );
            setApps(current =>
              (current || []).map(row =>
                row.id === page.app.id ? { ...row, ...page.app, widgets: row.widgets } : row
              )
            );
          })
          .catch(() => setError('Could not save your changes. They are kept on this page.'))
          .finally(() => setSaving(false));
      }, 700);
    },
    [base]
  );

  const edit = (patch: Partial<ClientApp>) => {
    const current = draftRef.current;
    if (!current) return;
    const next = { ...current, ...patch };
    draftRef.current = next;
    setDraft(next);
    save(next);
  };

  const editWidget = (id: string, patch: Partial<AppWidget>) => {
    const list = draftRef.current?.widgets || [];
    const before = list.find(widget => widget.id === id);
    let widgets = list.map(widget => (widget.id === id ? { ...widget, ...patch } : widget));
    if (before?.type === 'control') {
      // Outputs this control narrows follow it when it is renamed or pointed at another question.
      const after = widgets.find(widget => widget.id === id);
      if (after) widgets = relinkControl(widgets, before, after);
    }
    edit({ widgets });
  };

  /** Questions (columns with a short list of answers) of one dataset; '' is the project's main file. */
  const loadQuestions = useCallback(
    async (datasetId: string): Promise<ColumnChoice[]> => {
      const known = columnSetsRef.current[datasetId];
      if (known) return known;
      const query = datasetId ? `?dataset_id=${encodeURIComponent(datasetId)}` : '';
      const filters = await flowJson<{ filters?: ColumnChoice[] }>(
        `/api/projects/${projectId}/shares/viewer-control-options${query}`
      )
        .then(page => page.filters || [])
        .catch(() => [] as ColumnChoice[]);
      columnSetsRef.current = { ...columnSetsRef.current, [datasetId]: filters };
      setColumnSets(current => ({ ...current, [datasetId]: filters }));
      return filters;
    },
    [projectId]
  );

  const datasetOfRun = (runId: string): string =>
    String(savedRuns.find(run => run.id === runId)?.datasetId || runs[runId]?.dataset_id || '');

  /** Make an output narrow on every control built from a question its data also has. */
  const linkOutputToQuestions = async (outputId: string) => {
    const output = draftRef.current?.widgets.find(widget => widget.id === outputId);
    if (!output?.run_id) return;
    const questions = await loadQuestions(datasetOfRun(output.run_id));
    const current = draftRef.current?.widgets.find(widget => widget.id === outputId);
    if (!current || current.run_id !== output.run_id) return;
    const controls = (draftRef.current?.widgets || []).filter(widget => widget.type === 'control');
    const links = questionLinks(
      controls,
      current,
      questions.map(item => item.column)
    );
    if ((links.filter_by || []).length !== (current.filter_by || []).length) {
      editWidget(outputId, links);
    }
  };

  const pickOutput = (widget: AppWidget, runId: string) => {
    const nameOf = (id: string) => outputRows.find(item => item.value === id)?.label || '';
    const previous = nameOf(widget.run_id || '');
    // The widget keeps a name the owner typed; one that is just the output's name follows the pick.
    const label = !widget.label || widget.label === previous ? nameOf(runId) : widget.label;
    editWidget(widget.id, { run_id: runId, label });
    void linkOutputToQuestions(widget.id);
  };

  const addWidget = (type: AppWidgetType) => {
    const widget = newWidget(type);
    edit({ widgets: [...(draftRef.current?.widgets || []), widget] });
    setSelected(widget.id);
    setPanel('widget');
    if (type !== 'control') return;
    // A new control starts from a question in the file, with its answers filled in.
    void loadQuestions('').then(questions => {
      const first = usableQuestions(questions)[0];
      if (!first) return;
      const current = draftRef.current?.widgets.find(item => item.id === widget.id);
      if (!current || current.column || current.variable) return;
      const taken = (draftRef.current?.widgets || [])
        .filter(item => item.type === 'control' && item.id !== widget.id)
        .map(item => item.variable || '');
      editWidget(widget.id, controlFromQuestion(current, first, taken));
      for (const output of draftRef.current?.widgets || []) {
        if (output.type === 'output' && output.run_id) void linkOutputToQuestions(output.id);
      }
    });
  };

  const moveWidget = (id: string, offset: number) => {
    const list = [...(draftRef.current?.widgets || [])];
    const index = list.findIndex(widget => widget.id === id);
    const target = index + offset;
    if (index < 0 || target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    edit({ widgets: list });
  };

  const removeWidget = (id: string) => {
    const list = (draftRef.current?.widgets || []).filter(widget => widget.id !== id);
    edit({ widgets: list });
    setSelected(list[0]?.id || '');
  };

  const createApp = () => {
    setError('');
    void flowJson<{ app: ClientApp }>(base, {
      method: 'POST',
      body: JSON.stringify({
        title: 'New app',
        access: 'public',
        widgets: [
          { type: 'heading', content: projectName || 'Your app', level: 1 },
          { type: 'text', content: 'Add widgets from the list on the left.' },
        ],
      }),
    })
      .then(page => {
        setApps(current => [page.app, ...(current || [])]);
        setOpenId(page.app.id);
        setPanel('app');
      })
      .catch(() => setError('Could not create the app.'));
  };

  const deleteApp = () => {
    if (!draft) return;
    void flowJson(`${base}/${draft.id}`, { method: 'DELETE' })
      .then(() => {
        void flowJson(`/api/projects/${projectId}/shares/revoke-kind`, {
          method: 'POST',
          body: JSON.stringify({ kind: 'app', app_id: draft.id }),
        }).catch(() => undefined);
        const rest = (apps || []).filter(row => row.id !== draft.id);
        setApps(rest);
        setOpenId(rest[0]?.id || '');
      })
      .catch(() => setError('Could not delete the app.'));
  };

  const appShare = shares.find(share => share.kind === 'app' && share.app_id === draft?.id);

  const publish = () => {
    if (!draft) return;
    setNote('');
    void flowJson<{ share: Share }>(`/api/projects/${projectId}/shares`, {
      method: 'POST',
      body: JSON.stringify({ kind: 'app', app_id: draft.id }),
    })
      .then(() => loadShares())
      .then(() => setNote('Published. Anyone you give the link to opens the app as it is now.'))
      .catch(() => setError('Could not publish the app.'));
  };

  const saveAppPassword = () => {
    if (!appShare) return;
    const password = linkPassword.trim();
    if (!password) {
      setError('Enter a password, then save it.');
      return;
    }
    setPasswordBusy(true);
    setError('');
    void flowJson(`/api/projects/${projectId}/shares/${appShare.id}/password`, {
      method: 'PATCH',
      body: JSON.stringify({ password }),
    })
      .then(() => loadShares())
      .then(() => {
        setLinkPassword('');
        setNote('Password saved. Viewers must enter it.');
      })
      .catch(() => setError('Could not save the password.'))
      .finally(() => setPasswordBusy(false));
  };

  const unpublish = () => {
    if (!draft) return;
    void flowJson(`/api/projects/${projectId}/shares/revoke-kind`, {
      method: 'POST',
      body: JSON.stringify({ kind: 'app', app_id: draft.id }),
    })
      .then(() => loadShares())
      .then(() => setNote('Unpublished. The link no longer opens.'))
      .catch(() => setError('Could not unpublish the app.'));
  };

  const saveGroups = (next: LoginGroup[]) => {
    setGroups(next);
    void flowJson<{ groups: LoginGroup[] }>(`/api/projects/${projectId}/login-groups`, {
      method: 'PUT',
      body: JSON.stringify({ groups: next }),
    })
      .then(page => setGroups(page.groups))
      .catch(() => setError('Could not save the login groups.'));
  };

  const issues = useMemo(() => {
    if (!draft) return [];
    const local = browserIssues(draft.widgets, draft.js, timings, runtimeErrors);
    // The server and the browser can both name the same slow step; show each message once.
    const seen = new Set<string>();
    return [...serverIssues, ...local].filter(issue => {
      const key = `${issue.widget_id}|${issue.message}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [draft, serverIssues, timings, runtimeErrors]);
  const byWidget = useMemo(() => issuesByWidget(issues), [issues]);
  const flagged = useMemo(() => {
    const out: Record<string, 'error' | 'warning'> = {};
    for (const [id, list] of Object.entries(byWidget)) {
      if (!id) continue;
      out[id] = list.some(issue => issue.severity === 'error') ? 'error' : 'warning';
    }
    return out;
  }, [byWidget]);

  const picked = draft?.widgets.find(widget => widget.id === selected) || null;
  const previewGroups = previewAs === 'everyone' ? null : [previewAs];
  const readsOf = picked
    ? draft?.graph?.nodes.find(node => node.id === picked.id)?.reads || []
    : [];

  if (apps === null) {
    return (
      <section className="capps">
        <Loader centered size="sm" message="Loading apps" />
      </section>
    );
  }

  return (
    <section className="capps" aria-label="Apps">
      <aside className="capps-side">
        <div className="capps-side-head">
          <span className="capps-eyebrow">Your apps</span>
          <Button type="button" className="flow-btn" onClick={createApp}>
            New app
          </Button>
        </div>
        {apps.map(row => {
          const published = shares.some(share => share.kind === 'app' && share.app_id === row.id);
          return (
            <Button
              key={row.id}
              type="button"
              className="capps-app-row"
              data-active={row.id === openId || undefined}
              onClick={() => setOpenId(row.id)}
            >
              <strong>{row.title}</strong>
              <span>
                {published ? 'Published' : 'Draft'} · {accessLabel(row)} · {row.widgets.length}{' '}
                {row.widgets.length === 1 ? 'widget' : 'widgets'}
              </span>
            </Button>
          );
        })}
        {apps.length || loadError ? null : (
          <p className="flow-muted capps-empty">
            Build a page for a client from widgets: text, outputs, controls and your own code.
          </p>
        )}
        {draft ? (
          <div className="capps-library">
            <span className="capps-eyebrow">Widgets</span>
            <div className="capps-library-grid">
              {WIDGET_LIBRARY.map(item => (
                <Button
                  key={item.type}
                  type="button"
                  className="capps-lib-btn"
                  title={item.hint}
                  onClick={() => addWidget(item.type)}
                >
                  {item.label}
                </Button>
              ))}
            </div>
          </div>
        ) : null}
      </aside>

      {draft ? (
        <>
          <div className="capps-canvas">
            <div className="capps-canvas-bar">
              <div className="capps-preview-as">
                <span>Preview as</span>
                <ChoiceSelect
                  aria-label="Preview as"
                  value={previewAs}
                  onValueChange={setPreviewAs}
                  options={[
                    { value: 'everyone', label: 'Everyone' },
                    ...groups.map(group => ({ value: group.id, label: group.label })),
                  ]}
                />
              </div>
              <span
                className="capps-summary"
                data-state={issues.length ? 'warn' : 'ok'}
                role="status"
              >
                {saving ? 'Saving… · ' : ''}
                {issueSummary(issues, timings)}
              </span>
            </div>
            <div className="capps-stage">
              <ClientAppView
                app={draft}
                runs={runs}
                loadingRuns={loadingRuns}
                groupIds={previewGroups}
                selectedId={selected}
                issueIds={flagged}
                onSelect={id => {
                  setSelected(id);
                  setPanel('widget');
                }}
                onTimings={setTimings}
                onRuntimeErrors={setRuntimeErrors}
              />
              {draft.widgets.length ? null : (
                <p className="flow-muted">Add a widget from the list on the left.</p>
              )}
            </div>
            {issues.length ? (
              <ul className="capps-issues" aria-label="Problems">
                {issues.map((issue, index) => (
                  <li key={`${issue.widget_id}-${index}`} data-severity={issue.severity}>
                    <Button
                      type="button"
                      onClick={() => {
                        if (issue.widget_id) {
                          setSelected(issue.widget_id);
                          setPanel('widget');
                        }
                      }}
                    >
                      {issue.message}
                    </Button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>

          <aside className="capps-inspector">
            <Segmented
              className="capps-seg capps-tabs"
              aria-label="App settings"
              value={panel}
              onValueChange={setPanel}
              options={[
                { value: 'widget', label: 'Widget' },
                { value: 'app', label: 'App' },
                { value: 'style', label: 'Style and code' },
                { value: 'logins', label: 'Logins' },
              ]}
            />
            <div className="capps-panel">
              {panel === 'widget' ? (
                picked ? (
                  <>
                    <p className="capps-kind">{widgetTypeLabel(picked.type)}</p>
                    <WidgetFields
                      widget={picked}
                      outputs={outputRows}
                      questions={usableQuestions(columnSets[''] || [])}
                      takenNames={draft.widgets
                        .filter(widget => widget.type === 'control' && widget.id !== picked.id)
                        .map(widget => String(widget.variable || ''))}
                      controls={draft.widgets
                        .filter(widget => widget.type === 'control' && widget.variable)
                        .map(widget => String(widget.variable))}
                      columns={columns}
                      onPick={runId => pickOutput(picked, runId)}
                      onChange={patch => editWidget(picked.id, patch)}
                    />
                    <div className="capps-field">
                      <span>Who sees this</span>
                      {groups.length ? (
                        <div className="capps-groups">
                          <label className="capps-check">
                            <Checkbox
                              checked={!picked.visible_to_groups.length}
                              onCheckedChange={() =>
                                editWidget(picked.id, { visible_to_groups: [] })
                              }
                            />
                            <span>Everyone</span>
                          </label>
                          {groups.map(group => (
                            <label key={group.id} className="capps-check">
                              <Checkbox
                                checked={picked.visible_to_groups.includes(group.id)}
                                onCheckedChange={checked =>
                                  editWidget(picked.id, {
                                    visible_to_groups: checked
                                      ? [...picked.visible_to_groups, group.id]
                                      : picked.visible_to_groups.filter(id => id !== group.id),
                                  })
                                }
                              />
                              <span>{group.label}</span>
                            </label>
                          ))}
                        </div>
                      ) : (
                        <small>
                          Everyone. Add login groups on the Logins tab to show some widgets to some
                          people.
                        </small>
                      )}
                    </div>
                    {readsOf.length ? (
                      <div className="capps-reruns">
                        <span className="capps-eyebrow">Re-runs when</span>
                        <p>{readsOf.map(name => `${name} changes`).join(', ')}</p>
                      </div>
                    ) : null}
                    <div className="capps-row-actions">
                      <Button
                        type="button"
                        className="flow-btn"
                        onClick={() => moveWidget(picked.id, -1)}
                      >
                        Move up
                      </Button>
                      <Button
                        type="button"
                        className="flow-btn"
                        onClick={() => moveWidget(picked.id, 1)}
                      >
                        Move down
                      </Button>
                      <Button
                        type="button"
                        className="flow-btn"
                        onClick={() => removeWidget(picked.id)}
                      >
                        Remove
                      </Button>
                    </div>
                  </>
                ) : (
                  <p className="flow-muted">Pick a widget on the page to change it.</p>
                )
              ) : null}

              {panel === 'app' ? (
                <>
                  <div className="capps-field">
                    <span>Name</span>
                    <Input
                      aria-label="App name"
                      value={draft.title}
                      onChange={event => edit({ title: event.target.value })}
                    />
                  </div>
                  <div className="capps-field">
                    <span>Who can open the link</span>
                    <Segmented
                      className="capps-seg"
                      aria-label="Who can open the link"
                      value={draft.access}
                      onValueChange={access => edit({ access })}
                      options={[
                        { value: 'public', label: 'Anyone with the link' },
                        { value: 'signed_in', label: 'Signed-in only' },
                      ]}
                    />
                    <small>
                      {draft.access === 'signed_in'
                        ? 'People sign in first. Widgets limited to a login group show only to that group.'
                        : 'No sign-in needed. Widgets limited to a login group stay hidden from people who are not signed in.'}
                    </small>
                  </div>
                  <div className="capps-field">
                    <span>Publishing</span>
                    {appShare ? (
                      <>
                        <Input aria-label="App link" readOnly value={linkFor(appShare.token)} />
                        <div className="capps-row-actions">
                          <Button
                            type="button"
                            className="flow-btn"
                            onClick={() => {
                              void navigator.clipboard?.writeText(linkFor(appShare.token));
                              setNote('Link copied.');
                            }}
                          >
                            Copy link
                          </Button>
                          <Button type="button" className="flow-btn" onClick={unpublish}>
                            Unpublish
                          </Button>
                        </div>
                        <Input
                          type="password"
                          autoComplete="new-password"
                          aria-label="Link password"
                          placeholder="Set a password"
                          value={linkPassword}
                          onChange={event => setLinkPassword(event.target.value)}
                          onKeyDown={event => {
                            if (event.key === 'Enter') saveAppPassword();
                          }}
                        />
                        <Button
                          type="button"
                          className="flow-btn"
                          disabled={passwordBusy || !linkPassword.trim()}
                          onClick={saveAppPassword}
                        >
                          Save password
                        </Button>
                      </>
                    ) : (
                      <Button type="button" className="flow-btn primary" onClick={publish}>
                        Publish app
                      </Button>
                    )}
                    {note ? <small role="status">{note}</small> : null}
                  </div>
                  <div className="capps-row-actions">
                    <Button type="button" className="flow-btn" onClick={deleteApp}>
                      Delete app
                    </Button>
                  </div>
                </>
              ) : null}

              {panel === 'style' ? (
                <>
                  <div className="capps-field">
                    <span>Styling (CSS)</span>
                    <Textarea
                      aria-label="CSS"
                      className="capps-code"
                      rows={9}
                      spellCheck={false}
                      value={draft.css}
                      onChange={event => edit({ css: event.target.value })}
                    />
                    <small>
                      Applies to the published app only, and to the preview here. Selectors are kept
                      inside the app.
                    </small>
                  </div>
                  <div className="capps-field">
                    <span>JavaScript for the whole app</span>
                    <Textarea
                      aria-label="App JavaScript"
                      className="capps-code"
                      rows={9}
                      spellCheck={false}
                      value={draft.js}
                      onChange={event => edit({ js: event.target.value })}
                    />
                    <small>Runs before each custom-code widget, so they can share helpers.</small>
                  </div>
                </>
              ) : null}

              {panel === 'logins' ? (
                <>
                  <p className="flow-muted">
                    A login group is a set of people. Limit a widget to a group and only they see it
                    when signed in.
                  </p>
                  {groups.map(group => (
                    <div key={group.id} className="capps-group-card">
                      <Input
                        aria-label="Group name"
                        value={group.label}
                        onChange={event =>
                          setGroups(current =>
                            current.map(row =>
                              row.id === group.id ? { ...row, label: event.target.value } : row
                            )
                          )
                        }
                        onBlur={() => saveGroups(groups)}
                      />
                      <div className="capps-groups">
                        {people.map(person => (
                          <label key={person.user_id} className="capps-check">
                            <Checkbox
                              checked={group.member_user_ids.includes(person.user_id)}
                              onCheckedChange={checked =>
                                saveGroups(
                                  groups.map(row =>
                                    row.id === group.id
                                      ? {
                                          ...row,
                                          member_user_ids: checked
                                            ? [...row.member_user_ids, person.user_id]
                                            : row.member_user_ids.filter(
                                                id => id !== person.user_id
                                              ),
                                        }
                                      : row
                                  )
                                )
                              }
                            />
                            <span>{person.name}</span>
                          </label>
                        ))}
                      </div>
                      <GroupDataLimits
                        group={group}
                        columns={columns}
                        onChange={data_filters =>
                          saveGroups(
                            groups.map(row =>
                              row.id === group.id ? { ...row, data_filters } : row
                            )
                          )
                        }
                      />
                      <Button
                        type="button"
                        className="flow-btn"
                        onClick={() => saveGroups(groups.filter(row => row.id !== group.id))}
                      >
                        Remove group
                      </Button>
                    </div>
                  ))}
                  <Button
                    type="button"
                    className="flow-btn"
                    onClick={() =>
                      saveGroups([
                        ...groups,
                        {
                          id: `lg-${Math.random().toString(36).slice(2, 10)}`,
                          label: 'New group',
                          member_user_ids: [],
                        },
                      ])
                    }
                  >
                    Add login group
                  </Button>
                </>
              ) : null}
              {error ? <p className="flow-error">{error}</p> : null}
            </div>
          </aside>
        </>
      ) : (
        <div className="capps-canvas capps-blank">
          <h2>Client apps</h2>
          <p className="flow-muted">
            Build a page your client opens on their own: outputs, filters and notes, with your
            styling, and different content for each login group.
          </p>
          {loadError ? (
            <p className="flow-error" role="alert">
              Could not load your apps.{' '}
              <Button type="button" className="flow-btn" onClick={() => setReloadKey(k => k + 1)}>
                Try again
              </Button>
            </p>
          ) : null}
          <Button type="button" className="flow-btn primary" onClick={createApp}>
            New app
          </Button>
          {error ? <p className="flow-error">{error}</p> : null}
        </div>
      )}
    </section>
  );
}
