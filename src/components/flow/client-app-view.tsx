'use client';

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { ChoiceSelect } from '@/components/ui/select';
import { ClientOutput } from '@/components/flow/client-output';
import {
  affectedWidgetIds,
  changedNames,
  controlDefaults,
  displayValues,
  fillPlaceholders,
  onlyOutputs,
  optionLabel,
  scopeCss,
  visibleToGroup,
  widgetFrameDocument,
  type AppGraph,
  type AppValue,
  type AppValues,
  type AppWidget,
  type WidgetTimings,
} from '@/lib/client-apps';
import './client-app.css';
import { Loader } from '@/components/molecules/loading';

/**
 * Output numbers a published app works out for this viewer. `results` replace the saved output
 * of a widget, `hidden` says why a widget shows no numbers, and `pending` are being worked out.
 */
export type AppOutputState = {
  results: Record<string, Record<string, unknown>>;
  hidden: Record<string, string>;
  pending: string[];
};

export type ViewableApp = {
  id: string;
  css: string;
  js: string;
  widgets: AppWidget[];
  graph?: AppGraph;
};

const SCOPE = '.capp-root';

function CodeFrame({
  widget,
  appJs,
  css,
  values,
  version,
  onSet,
  onError,
  onRendered,
}: {
  widget: AppWidget;
  appJs: string;
  css: string;
  values: AppValues;
  version: number;
  onSet: (name: string, value: AppValue) => void;
  onError: (id: string, message: string) => void;
  onRendered: (id: string, ms: number) => void;
}) {
  const valuesRef = useRef(values);
  valuesRef.current = values;
  const frameRef = useRef<HTMLIFrameElement>(null);
  // The frame is rebuilt only when its own version moves: that is the re-run.
  const srcDoc = useMemo(
    () =>
      widgetFrameDocument({
        widgetId: widget.id,
        html: widget.html || '',
        js: widget.js || '',
        appJs,
        css,
        values: valuesRef.current,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [widget.id, widget.html, widget.js, appJs, css, version]
  );
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== frameRef.current?.contentWindow) return;
      const data = (event.data || {}) as Record<string, unknown>;
      if (data.id !== widget.id) return;
      if (data.type === 'tensr:set') onSet(String(data.name), data.value as AppValue);
      else if (data.type === 'tensr:error') onError(widget.id, String(data.message || ''));
      else if (data.type === 'tensr:rendered') onRendered(widget.id, Number(data.ms) || 0);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [widget.id, onSet, onError, onRendered]);
  // Values that did not touch this frame still reach code that listens with Tensr.onChange.
  useEffect(() => {
    frameRef.current?.contentWindow?.postMessage({ type: 'tensr:values', values }, '*');
  }, [values]);
  return (
    <iframe
      ref={frameRef}
      className="capp-frame"
      title={widget.label || 'Custom code'}
      sandbox="allow-scripts"
      srcDoc={srcDoc}
    />
  );
}

/**
 * Times how long a widget takes to draw, from render to commit. Only a re-run of that
 * widget (its version moving) measures again, so a slow step is the step itself.
 */
function TimedSection({
  id,
  measure,
  version,
  onTiming,
  children,
}: {
  id: string;
  measure: boolean;
  version: number;
  onTiming: (id: string, ms: number) => void;
  children: ReactNode;
}) {
  const started = useRef(0);
  started.current = typeof performance === 'undefined' ? 0 : performance.now();
  useLayoutEffect(() => {
    if (!measure || typeof performance === 'undefined') return;
    onTiming(id, performance.now() - started.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, measure, version]);
  return <>{children}</>;
}

function ControlWidget({
  widget,
  value,
  onChange,
}: {
  widget: AppWidget;
  value: AppValue | undefined;
  onChange: (value: AppValue) => void;
}) {
  const name = widget.variable || widget.label || 'Choice';
  const options = widget.options || [];
  if (widget.control === 'checkbox') {
    return (
      <label className="capp-control-row">
        <Checkbox checked={Boolean(value)} onCheckedChange={next => onChange(next === true)} />
        <span>{name}</span>
      </label>
    );
  }
  if (widget.control === 'buttons') {
    return (
      <div className="capp-control-row">
        <span className="capp-control-label">{name}</span>
        <Segmented
          className="capp-segmented"
          aria-label={name}
          value={String(value ?? '')}
          onValueChange={onChange}
          options={options.map(option => ({ value: option, label: optionLabel(widget, option) }))}
        />
      </div>
    );
  }
  if (widget.control === 'text' || widget.control === 'number') {
    return (
      <div className="capp-control-row">
        <span className="capp-control-label">{name}</span>
        <Input
          aria-label={name}
          className="capp-input"
          type={widget.control === 'number' ? 'number' : 'text'}
          value={String(value ?? '')}
          onChange={event => onChange(event.target.value)}
        />
      </div>
    );
  }
  return (
    <div className="capp-control-row">
      <span className="capp-control-label">{name}</span>
      <ChoiceSelect
        aria-label={name}
        className="capp-select"
        value={String(value ?? '')}
        onValueChange={onChange}
        options={options.map(option => ({ value: option, label: optionLabel(widget, option) }))}
      />
    </div>
  );
}

function WidgetBody({
  widget,
  values,
  shown,
  runs,
  outputs,
  editing,
  loadingRuns,
  appJs,
  css,
  version,
  onValue,
  onError,
  onRendered,
}: {
  widget: AppWidget;
  values: AppValues;
  /** Values as a reader reads them (labels, not codes), for text. */
  shown: AppValues;
  runs: Record<string, Record<string, unknown>>;
  outputs?: AppOutputState;
  /** In the builder: an output with nothing picked says so instead of showing nothing. */
  editing: boolean;
  loadingRuns: string[];
  appJs: string;
  css: string;
  version: number;
  onValue: (name: string, value: AppValue) => void;
  onError: (id: string, message: string) => void;
  onRendered: (id: string, ms: number) => void;
}) {
  const fill = (text: string) => fillPlaceholders(text, shown);
  switch (widget.type) {
    case 'heading': {
      const text = fill(widget.content || '');
      if (widget.level === 1) return <h1 className="capp-heading capp-h1">{text}</h1>;
      if (widget.level === 3) return <h3 className="capp-heading capp-h3">{text}</h3>;
      return <h2 className="capp-heading capp-h2">{text}</h2>;
    }
    case 'text':
      return <p className="capp-text">{fill(widget.content || '')}</p>;
    case 'callout':
      return (
        <p className="capp-callout" data-tone={widget.tone || 'info'}>
          {fill(widget.content || '')}
        </p>
      );
    case 'kpi':
      return (
        <div className="capp-kpi">
          <div className="capp-kpi-value">{fill(widget.content || '')}</div>
          <div className="capp-kpi-caption">{fill(widget.caption || widget.label || '')}</div>
        </div>
      );
    case 'image':
      return widget.url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="capp-image" src={widget.url} alt={fill(widget.alt || widget.label || '')} />
      ) : null;
    case 'control': {
      const name = widget.variable || '';
      return (
        <ControlWidget widget={widget} value={values[name]} onChange={v => onValue(name, v)} />
      );
    }
    case 'output': {
      const runId = widget.run_id || '';
      if (!runId) {
        // Nothing picked yet: an empty state in the builder, nothing on a published page.
        return editing ? (
          <p className="capp-empty">
            <strong>Pick a saved output</strong>
            Choose a table or chart from your Outputs in the panel on the right.
          </p>
        ) : null;
      }
      const reason = outputs?.hidden[widget.id];
      if (reason) return <p className="capp-missing">{reason}</p>;
      if (outputs?.pending.includes(widget.id)) {
        return (
          <p className="capp-missing" role="status">
            Updating the numbers…
          </p>
        );
      }
      const run = outputs?.results[widget.id] ?? runs[runId];
      if (run) return <ClientOutput run={run} label={widget.label} />;
      if (loadingRuns.includes(runId)) {
        return <Loader centered size="sm" message="Loading output" />;
      }
      return (
        <p className="capp-missing">
          This part of the app could not load. The rest of the page is unaffected.
        </p>
      );
    }
    case 'html':
      return (
        <CodeFrame
          widget={widget}
          appJs={appJs}
          css={css}
          values={values}
          version={version}
          onSet={onValue}
          onError={onError}
          onRendered={onRendered}
        />
      );
    default:
      return null;
  }
}

/**
 * One rendered client app. A change to a value re-runs only the widgets that read it
 * (the app's dependency graph); every other widget keeps what it drew.
 */
export function ClientAppView({
  app,
  runs,
  groupIds,
  outputs,
  loadingRuns,
  onNarrow,
  selectedId,
  issueIds,
  onSelect,
  onTimings,
  onRuntimeErrors,
}: {
  app: ViewableApp;
  runs: Record<string, Record<string, unknown>>;
  /** Published apps: numbers worked out for this viewer, in place of the saved outputs. */
  outputs?: AppOutputState;
  /** Builder: saved outputs still being fetched. */
  loadingRuns?: string[];
  /** A value changed: these output widgets need their numbers worked out again. */
  onNarrow?: (values: AppValues, widgetIds: string[]) => void;
  /** Login groups to show the app as. null shows everything (the owner's preview). */
  groupIds: string[] | null;
  selectedId?: string;
  /** Widgets with a problem or a slow step, outlined in the builder. */
  issueIds?: Record<string, 'error' | 'warning'>;
  onSelect?: (id: string) => void;
  onTimings?: (timings: WidgetTimings) => void;
  onRuntimeErrors?: (errors: Record<string, string>) => void;
}) {
  const widgets = useMemo(
    () => app.widgets.filter(widget => visibleToGroup(widget, groupIds)),
    [app.widgets, groupIds]
  );
  const defaults = useMemo(() => controlDefaults(widgets), [widgets]);
  const [values, setValues] = useState<AppValues>(defaults);
  const [versions, setVersions] = useState<Record<string, number>>({});
  const valuesRef = useRef(values);
  valuesRef.current = values;
  const timingsRef = useRef<WidgetTimings>({});
  const errorsRef = useRef<Record<string, string>>({});
  const graphRef = useRef(app.graph);
  graphRef.current = app.graph;
  const widgetsRef = useRef(widgets);
  widgetsRef.current = widgets;
  const onNarrowRef = useRef(onNarrow);
  onNarrowRef.current = onNarrow;

  // A new app, or new controls, start from their own defaults and run everything once.
  useEffect(() => {
    setValues(previous => ({ ...defaults, ...previous }));
  }, [defaults]);

  const setValue = useCallback((name: string, value: AppValue) => {
    const before = valuesRef.current;
    if (before[name] === value) return;
    const after = { ...before, [name]: value };
    valuesRef.current = after;
    setValues(after);
    const rerun = affectedWidgetIds(graphRef.current, changedNames(before, after));
    const outputIds = onlyOutputs(widgetsRef.current, rerun);
    if (outputIds.length) onNarrowRef.current?.(after, outputIds);
    if (rerun.length) {
      setVersions(current => {
        const next = { ...current };
        for (const id of rerun) next[id] = (next[id] || 0) + 1;
        return next;
      });
    }
  }, []);

  const noteTiming = useCallback(
    (id: string, ms: number) => {
      const rounded = Math.round(ms);
      if (timingsRef.current[id] === rounded) return;
      timingsRef.current = { ...timingsRef.current, [id]: rounded };
      onTimings?.(timingsRef.current);
    },
    [onTimings]
  );
  const noteError = useCallback(
    (id: string, message: string) => {
      errorsRef.current = { ...errorsRef.current, [id]: message };
      onRuntimeErrors?.(errorsRef.current);
    },
    [onRuntimeErrors]
  );

  const css = useMemo(() => scopeCss(app.css || '', SCOPE), [app.css]);
  const shown = useMemo(() => displayValues(widgets, values), [widgets, values]);

  return (
    <div className="capp-root">
      {css ? <style>{css}</style> : null}
      {widgets.map(widget => {
        const flag = issueIds?.[widget.id];
        return (
          <TimedSection
            key={widget.id}
            id={widget.id}
            measure={widget.type !== 'html'}
            version={versions[widget.id] || 0}
            onTiming={noteTiming}
          >
            <section
              className="capp-widget"
              data-type={widget.type}
              data-selected={selectedId === widget.id || undefined}
              data-issue={flag}
            >
              {onSelect ? (
                <Button
                  type="button"
                  className="capp-pick"
                  aria-label={`Edit ${widget.label || widget.type}`}
                  onClick={() => onSelect(widget.id)}
                />
              ) : null}
              <WidgetBody
                widget={widget}
                values={values}
                shown={shown}
                runs={runs}
                outputs={outputs}
                editing={Boolean(onSelect)}
                loadingRuns={loadingRuns || []}
                appJs={app.js || ''}
                css={app.css || ''}
                version={versions[widget.id] || 0}
                onValue={setValue}
                onError={noteError}
                onRendered={noteTiming}
              />
            </section>
          </TimedSection>
        );
      })}
    </div>
  );
}
