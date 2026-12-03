'use client';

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
import {
  WIDGET_LIBRARY,
  appBasePath,
  browserIssues,
  issueSummary,
  issuesByWidget,
  newWidget,
  widgetName,
  widgetTypeLabel,
  type AppIssue,
  type AppWidget,
  type AppWidgetType,
  type ClientApp,
  type LoginGroup,
  type WidgetTimings,
} from '@/lib/client-apps';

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
  onChange,
}: {
  widget: AppWidget;
  outputs: { value: string; label: string }[];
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
          {widget.control === 'select' || widget.control === 'buttons' ? (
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
            options={outputs}
            onValueChange={value =>
              onChange({
                run_id: value,
                label: widget.label || outputs.find(item => item.value === value)?.label || '',
              })
            }
          />
          <small>Shows the table or chart exactly as it is in your Outputs.</small>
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
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draftRef = useRef<ClientApp | null>(null);

  const outputsQuery = useProjectOutputs(projectId, files);
  const outputRows = useMemo(
    () =>
      (outputsQuery.data?.runs || []).map(run => ({ value: run.id, label: run.title || 'Output' })),
    [outputsQuery.data]
  );
  const [runs, setRuns] = useState<Record<string, Record<string, unknown>>>({});
  const requestedRuns = useRef(new Set<string>());

  const loadShares = useCallback(
    () =>
      flowJson<{ shares?: Share[] }>(`/api/projects/${projectId}/shares`)
        .then(page => setShares(page.shares || []))
        .catch(() => setShares([])),
    [projectId]
  );

  useEffect(() => {
    let live = true;
    void flowJson<{ apps?: ClientApp[] }>(base)
      .then(page => {
        if (!live) return;
        const rows = page.apps || [];
        setApps(rows);
        setOpenId(current => current || rows[0]?.id || '');
      })
      .catch(() => live && setApps([]));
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
  }, [base, projectId, queryClient, loadShares]);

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
        .catch(() => requestedRuns.current.delete(id));
    }
  }, [draft?.widgets]);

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

  const editWidget = (id: string, patch: Partial<AppWidget>) =>
    edit({
      widgets: (draftRef.current?.widgets || []).map(widget =>
        widget.id === id ? { ...widget, ...patch } : widget
      ),
    });

  const addWidget = (type: AppWidgetType) => {
    const widget = newWidget(type);
    edit({ widgets: [...(draftRef.current?.widgets || []), widget] });
    setSelected(widget.id);
    setPanel('widget');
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
        <p className="flow-muted">Loading apps…</p>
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
        {apps.length ? null : (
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
          <Button type="button" className="flow-btn primary" onClick={createApp}>
            New app
          </Button>
          {error ? <p className="flow-error">{error}</p> : null}
        </div>
      )}
    </section>
  );
}
