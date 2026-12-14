'use client';
import { Loader } from '@/components/molecules/loading';

import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { ChoiceSelect } from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/rest';
import { flowJson } from '@/lib/flow-api';
import { MIN_VIEWER_BASE } from '@/lib/share-viewer-controls';
import './share-viewer-picker-extras.css';
import {
  buildCombinedGroupControl,
  controlsFromSelection,
  exploreConfigFromSelection,
  filterSummary,
  choiceStyleOf,
  normalizePickerOptions,
  pickedChoiceColumns,
  pickedCountLabel,
  selectionFromControls,
  weightingSummary,
  type ChoiceStyle,
  type PickerOptions,
  type PickerSelection,
} from '@/lib/share-viewer-picker';

const TYPE_CHOICES = [
  { value: 'dropdown', label: 'Drop-down' },
  { value: 'listbox', label: 'List box' },
  { value: 'buttons', label: 'Buttons' },
  { value: 'tabs', label: 'Tabs' },
  { value: 'slider', label: 'Slider' },
  { value: 'visualization', label: 'Chart type' },
];

/** Paper "TEN-152 · Share modal · Choose viewer filters" + explore artboard. */
const DEFAULT_SMALL_BASE = 'Not enough people in this group';

function calculatorFromShare(raw: unknown): {
  enabled: boolean;
  label: string;
  formula: string;
  inputA: string;
  inputB: string;
  defaultA: string;
  defaultB: string;
  outputLabel: string;
} {
  const rows = Array.isArray(raw) ? raw : [];
  const first = rows.find(row => row && typeof row === 'object') as
    | {
        label?: string;
        formula?: string;
        output_label?: string;
        inputs?: { name?: string; label?: string; default?: number }[];
      }
    | undefined;
  const inputs = Array.isArray(first?.inputs) ? first.inputs : [];
  return {
    enabled: Boolean(first),
    label: String(first?.label || 'Pricing calculator'),
    formula: String(first?.formula || 'price * (1 + uplift)'),
    inputA: String(inputs[0]?.label || inputs[0]?.name || 'Price'),
    inputB: String(inputs[1]?.label || inputs[1]?.name || 'Uplift'),
    defaultA: String(inputs[0]?.default ?? 10),
    defaultB: String(inputs[1]?.default ?? 0.1),
    outputLabel: String(first?.output_label || 'Result'),
  };
}

export function ShareViewerPickerDialog({
  projectId,
  shareId,
  datasetId,
  currentControls,
  currentCalculators,
  currentSmallBaseMessage,
  exploreMode,
  exploreHiddenColumns,
  onClose,
  onSaved,
}: {
  projectId: string;
  shareId: string;
  /** The file an output share is on. A published report uses the project's file. */
  datasetId?: string | null;
  currentControls?: unknown;
  currentCalculators?: unknown;
  currentSmallBaseMessage?: string | null;
  exploreMode?: boolean;
  exploreHiddenColumns?: unknown;
  onClose: () => void;
  onSaved: (count: number) => void;
}) {
  const [options, setOptions] = useState<PickerOptions | null>(null);
  const [selection, setSelection] = useState<PickerSelection>(() =>
    selectionFromControls(currentControls, {
      exploreMode,
      exploreHiddenColumns,
    })
  );
  const [calculator, setCalculator] = useState(() => calculatorFromShare(currentCalculators));
  const [smallBaseMessage, setSmallBaseMessage] = useState(
    () => String(currentSmallBaseMessage || '').trim() || DEFAULT_SMALL_BASE
  );
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    const query = datasetId ? `?dataset_id=${encodeURIComponent(datasetId)}` : '';
    void flowJson<unknown>(`/api/projects/${projectId}/shares/viewer-control-options${query}`)
      .then(body => {
        if (live) setOptions(normalizePickerOptions(body));
      })
      .catch(err => {
        if (!live) return;
        setOptions({ datasetId: null, filters: [], weights: [] });
        setError(err instanceof Error ? err.message : 'Could not load the filters');
      });
    return () => {
      live = false;
    };
  }, [projectId, datasetId]);

  const summary = useMemo(
    () => (options ? pickedCountLabel(options, selection) : ''),
    [options, selection]
  );

  const groupsPreview = useMemo(() => {
    if (!options || selection.groupColumns.length < 2) return null;
    const control = buildCombinedGroupControl(options, selection.groupColumns);
    if (!control) return null;
    const labels = Object.values((control.value_labels as Record<string, string>) || {});
    return labels.filter(Boolean).slice(0, 12);
  }, [options, selection.groupColumns]);

  const toggleFilter = (column: string, type: ChoiceStyle | 'date', on: boolean) => {
    setSelection(previous => {
      const filters = { ...previous.filters };
      if (on) filters[column] = { column, type, hideFromViewers: false };
      else delete filters[column];
      const exploreHiddenColumns = previous.exploreHiddenColumns.filter(
        name => name !== column || on
      );
      const groupColumns = on
        ? previous.groupColumns
        : previous.groupColumns.filter(name => name !== column);
      return {
        ...previous,
        filters,
        exploreHiddenColumns,
        groupColumns: groupColumns.length >= 2 ? groupColumns : [],
        variableSwapColumn:
          previous.variableSwapColumn === column && !on ? '' : previous.variableSwapColumn,
      };
    });
  };

  const save = () => {
    if (!options) return;
    setBusy(true);
    setError('');
    const controls = controlsFromSelection(options, selection, currentControls);
    const explore = exploreConfigFromSelection(selection);
    const nameA = 'price';
    const nameB = 'uplift';
    const calculators = calculator.enabled
      ? [
          {
            id: 'price',
            label: calculator.label.trim() || 'Calculator',
            formula: calculator.formula.trim() || `${nameA} * (1 + ${nameB})`,
            inputs: [
              {
                name: nameA,
                label: calculator.inputA.trim() || 'Price',
                default: Number(calculator.defaultA) || 0,
              },
              {
                name: nameB,
                label: calculator.inputB.trim() || 'Uplift',
                default: Number(calculator.defaultB) || 0,
              },
            ],
            output_label: calculator.outputLabel.trim() || 'Result',
          },
        ]
      : [];
    void flowJson(`/api/projects/${projectId}/shares/${shareId}/viewer-controls`, {
      method: 'PATCH',
      body: JSON.stringify({
        viewer_controls: controls,
        explore_mode: explore.explore_mode,
        explore_hidden_columns: explore.explore_hidden_columns,
        small_base_message: smallBaseMessage.trim() || DEFAULT_SMALL_BASE,
        calculators,
      }),
    })
      .then(() => {
        onSaved(controls.length);
        onClose();
      })
      .catch(err => {
        setError(err instanceof Error ? err.message : 'Could not save the filters');
        setBusy(false);
      });
  };

  const swapChoices = useMemo(() => {
    if (!options) return [{ value: '', label: 'Off' }];
    return [
      { value: '', label: 'Off' },
      ...options.filters
        .filter(filter => filter.type !== 'date')
        .map(filter => ({ value: filter.column, label: filter.label })),
    ];
  }, [options]);

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent className="share-dialog share-viewer-picker flow-modal">
        <DialogHeader className="share-head flow-modal-head">
          <DialogTitle>Viewer filters</DialogTitle>
          <DialogDescription>
            Choose what people with the published link can change. Results for fewer than{' '}
            {MIN_VIEWER_BASE} respondents stay hidden from them.
          </DialogDescription>
        </DialogHeader>
        <div className="share-body share-scroll flow-modal-body">
          {options === null ? (
            <div className="share-picker-loading" data-testid="share-picker-loading">
              <Loader size="sm" centered message="Loading questions" />
              {[0, 1, 2].map(row => (
                <div key={row} className="share-picker-row share-picker-row-loading" aria-hidden>
                  <Skeleton className="h-4 w-4" />
                  <span className="share-who">
                    <Skeleton className="h-4 w-40" />
                    <Skeleton className="mt-1 h-3 w-64" />
                  </span>
                </div>
              ))}
            </div>
          ) : null}
          {options && options.filters.length ? (
            <section aria-label="Filters viewers can use" className="share-picker-section">
              <span className="share-label">Filters viewers can use</span>
              {options.filters.map(filter => {
                const pick = selection.filters[filter.column];
                return (
                  <div key={filter.column} className="share-picker-row">
                    <Checkbox
                      checked={Boolean(pick)}
                      onCheckedChange={value =>
                        toggleFilter(filter.column, filter.type, value === true)
                      }
                      aria-label={filter.label}
                    />
                    <span className="share-who">
                      <strong>{filter.label}</strong>
                      <span>{filterSummary(filter)}</span>
                    </span>
                    {pick && filter.type !== 'date' ? (
                      <ChoiceSelect
                        className="share-picker-type"
                        aria-label={`${filter.label} style`}
                        value={pick.type}
                        options={TYPE_CHOICES}
                        onValueChange={value =>
                          toggleFilter(filter.column, choiceStyleOf(value), true)
                        }
                      />
                    ) : null}
                  </div>
                );
              })}
            </section>
          ) : null}
          {options && !options.filters.length && !error ? (
            <p className="flow-muted">
              This file has no question with a small set of answers to filter by.
            </p>
          ) : null}
          {options && options.weights.length ? (
            <section aria-label="Weighting" className="share-picker-section">
              <span className="share-label">Weighting</span>
              <div className="share-picker-row">
                <Checkbox
                  checked={selection.weighting}
                  onCheckedChange={value =>
                    setSelection(previous => ({ ...previous, weighting: value === true }))
                  }
                  aria-label="Let viewers switch weighting"
                />
                <span className="share-who">
                  <strong>Let viewers switch weighting</strong>
                  <span>{weightingSummary(options.weights)}</span>
                </span>
              </div>
            </section>
          ) : null}
          {options &&
          Object.keys(selection.filters).filter(column => {
            const filter = options.filters.find(row => row.column === column);
            return filter && filter.type !== 'date';
          }).length >= 2 ? (
            <section aria-label="Groups on the published link" className="share-picker-section">
              <span className="share-label">Groups on the published link</span>
              <div className="share-picker-row">
                <Checkbox
                  checked={selection.groupColumns.length >= 2}
                  onCheckedChange={value =>
                    setSelection(previous => {
                      if (value !== true) return { ...previous, groupColumns: [] };
                      const picked = pickedChoiceColumns(options, previous).slice(0, 3);
                      return { ...previous, groupColumns: picked.length >= 2 ? picked : [] };
                    })
                  }
                  aria-label="Combine filters into Groups"
                />
                <span className="share-who">
                  <strong>Combine filters into Groups</strong>
                  <span>One left-rail list of combinations (for example market × role)</span>
                </span>
              </div>
              {selection.groupColumns.length >= 2
                ? options.filters
                    .filter(
                      filter => filter.type !== 'date' && Boolean(selection.filters[filter.column])
                    )
                    .map(filter => {
                      const on = selection.groupColumns.includes(filter.column);
                      return (
                        <div key={`group-${filter.column}`} className="share-picker-row">
                          <Checkbox
                            checked={on}
                            onCheckedChange={value =>
                              setSelection(previous => {
                                const set = new Set(previous.groupColumns);
                                if (value === true) set.add(filter.column);
                                else set.delete(filter.column);
                                const next = [...set];
                                return {
                                  ...previous,
                                  groupColumns: next.length >= 2 ? next : [],
                                };
                              })
                            }
                            aria-label={`Include ${filter.label} in Groups`}
                          />
                          <span className="share-who">
                            <strong>{filter.label}</strong>
                            <span>{on ? 'In the Groups list' : 'Not in Groups'}</span>
                          </span>
                        </div>
                      );
                    })
                : null}
              {groupsPreview?.length ? (
                <div
                  className="share-picker-groups-preview"
                  aria-label="Groups the published page will show"
                >
                  <span className="share-label">On the published page</span>
                  <ul>
                    <li>(All)</li>
                    {groupsPreview.map(label => (
                      <li key={label}>{label}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </section>
          ) : null}
          {options && options.filters.filter(filter => filter.type !== 'date').length >= 2 ? (
            <section aria-label="Variable shown" className="share-picker-section">
              <span className="share-label">Variable shown</span>
              <div className="share-picker-row">
                <Checkbox
                  checked={Boolean(selection.variableSwapColumn)}
                  onCheckedChange={value =>
                    setSelection(previous => {
                      if (value !== true) {
                        return { ...previous, variableSwapColumn: '' };
                      }
                      if (previous.variableSwapColumn) return previous;
                      const first =
                        options.filters.find(filter => filter.type !== 'date')?.column || '';
                      return { ...previous, variableSwapColumn: first };
                    })
                  }
                  aria-label="Let viewers swap the question shown"
                />
                <span className="share-who">
                  <strong>Let viewers swap the question shown</strong>
                  <span>They pick another labelled question in place of this one</span>
                </span>
                {selection.variableSwapColumn ? (
                  <ChoiceSelect
                    className="share-picker-type"
                    aria-label="Question viewers can swap"
                    value={selection.variableSwapColumn}
                    options={swapChoices.filter(choice => choice.value)}
                    onValueChange={value =>
                      setSelection(previous => ({ ...previous, variableSwapColumn: value }))
                    }
                  />
                ) : null}
              </div>
            </section>
          ) : null}
          {options ? (
            <section aria-label="Explore mode" className="share-picker-section">
              <span className="share-label">Explore mode</span>
              <div className="share-picker-row">
                <Checkbox
                  checked={selection.exploreMode}
                  onCheckedChange={value =>
                    setSelection(previous => ({
                      ...previous,
                      exploreMode: value === true,
                      exploreHiddenColumns: value === true ? previous.exploreHiddenColumns : [],
                    }))
                  }
                  aria-label="Explore mode"
                />
                <span className="share-who">
                  <strong>Explore mode</strong>
                  <span>Hide chosen questions from the filter list on the published link</span>
                </span>
              </div>
              {selection.exploreMode
                ? options.filters.map(filter => {
                    const on = selection.exploreHiddenColumns.includes(filter.column);
                    const hiddenInView = Boolean(selection.filters[filter.column]?.hideFromViewers);
                    return (
                      <div key={`explore-${filter.column}`} className="share-picker-row">
                        <Checkbox
                          checked={on}
                          onCheckedChange={value =>
                            setSelection(previous => {
                              const set = new Set(previous.exploreHiddenColumns);
                              if (value === true) set.add(filter.column);
                              else set.delete(filter.column);
                              return {
                                ...previous,
                                exploreHiddenColumns: [...set],
                              };
                            })
                          }
                          aria-label={`Hide ${filter.label} from viewers`}
                        />
                        <span className="share-who">
                          <strong>Hide {filter.label}</strong>
                          <span>
                            {hiddenInView
                              ? 'Also hidden in view mode'
                              : 'Not offered in the filter bar when explore is on'}
                          </span>
                        </span>
                      </div>
                    );
                  })
                : null}
              {Object.keys(selection.filters).length ? (
                <>
                  <span className="share-label" style={{ marginTop: 8 }}>
                    Hidden filters in view mode
                  </span>
                  {Object.values(selection.filters).map(pick => {
                    const filter = options.filters.find(row => row.column === pick.column);
                    if (!filter) return null;
                    return (
                      <div key={`hide-${pick.column}`} className="share-picker-row">
                        <Checkbox
                          checked={Boolean(pick.hideFromViewers)}
                          onCheckedChange={value =>
                            setSelection(previous => ({
                              ...previous,
                              filters: {
                                ...previous.filters,
                                [pick.column]: {
                                  ...pick,
                                  hideFromViewers: value === true,
                                },
                              },
                            }))
                          }
                          aria-label={`Hide ${filter.label} in view mode`}
                        />
                        <span className="share-who">
                          <strong>{filter.label}</strong>
                          <span>Keep on the share but do not show this control to viewers</span>
                        </span>
                      </div>
                    );
                  })}
                </>
              ) : null}
            </section>
          ) : null}
          {options ? (
            <section aria-label="Viewer calculator" className="share-picker-section">
              <span className="share-label">Viewer calculator</span>
              <div className="share-picker-row">
                <Checkbox
                  checked={calculator.enabled}
                  onCheckedChange={value =>
                    setCalculator(previous => ({ ...previous, enabled: value === true }))
                  }
                  aria-label="Offer a calculator on the published link"
                />
                <span className="share-who">
                  <strong>Offer a calculator</strong>
                  <span>Viewers enter numbers and see a formula result on the public link</span>
                </span>
              </div>
              {calculator.enabled ? (
                <div className="share-picker-extras">
                  <label className="share-picker-extra-field">
                    <span>Title</span>
                    <Input
                      aria-label="Calculator title"
                      value={calculator.label}
                      onChange={event =>
                        setCalculator(previous => ({ ...previous, label: event.target.value }))
                      }
                    />
                  </label>
                  <label className="share-picker-extra-field">
                    <span>Formula</span>
                    <Input
                      aria-label="Calculator formula"
                      value={calculator.formula}
                      onChange={event =>
                        setCalculator(previous => ({ ...previous, formula: event.target.value }))
                      }
                    />
                  </label>
                  <div className="share-picker-extra-grid">
                    <label className="share-picker-extra-field">
                      <span>Input 1</span>
                      <Input
                        aria-label="Calculator input 1"
                        value={calculator.inputA}
                        onChange={event =>
                          setCalculator(previous => ({ ...previous, inputA: event.target.value }))
                        }
                      />
                    </label>
                    <label className="share-picker-extra-field">
                      <span>Default</span>
                      <Input
                        aria-label="Calculator input 1 default"
                        value={calculator.defaultA}
                        onChange={event =>
                          setCalculator(previous => ({ ...previous, defaultA: event.target.value }))
                        }
                      />
                    </label>
                    <label className="share-picker-extra-field">
                      <span>Input 2</span>
                      <Input
                        aria-label="Calculator input 2"
                        value={calculator.inputB}
                        onChange={event =>
                          setCalculator(previous => ({ ...previous, inputB: event.target.value }))
                        }
                      />
                    </label>
                    <label className="share-picker-extra-field">
                      <span>Default</span>
                      <Input
                        aria-label="Calculator input 2 default"
                        value={calculator.defaultB}
                        onChange={event =>
                          setCalculator(previous => ({ ...previous, defaultB: event.target.value }))
                        }
                      />
                    </label>
                  </div>
                  <label className="share-picker-extra-field">
                    <span>Result label</span>
                    <Input
                      aria-label="Calculator result label"
                      value={calculator.outputLabel}
                      onChange={event =>
                        setCalculator(previous => ({
                          ...previous,
                          outputLabel: event.target.value,
                        }))
                      }
                    />
                  </label>
                </div>
              ) : null}
            </section>
          ) : null}
          {options ? (
            <section aria-label="When too few people match" className="share-picker-section">
              <span className="share-label">When too few people match</span>
              <label className="share-picker-extra-field">
                <span>Message on charts and tables</span>
                <Input
                  aria-label="Small base message"
                  value={smallBaseMessage}
                  onChange={event => setSmallBaseMessage(event.target.value)}
                />
              </label>
              <p className="share-picker-extra-note">
                Shown when a filter leaves fewer than {MIN_VIEWER_BASE} respondents.
              </p>
            </section>
          ) : null}
          {error ? <p className="flow-error">{error}</p> : null}
        </div>
        <div className="share-foot flow-modal-foot">
          <span className="share-foot-note">{options === null ? 'Fetching…' : summary}</span>
          <span className="share-picker-actions">
            <Button className="flow-btn" type="button" onClick={onClose}>
              Cancel
            </Button>
            <Button
              className="flow-btn primary"
              type="button"
              disabled={busy || options === null}
              onClick={save}
            >
              Save filters
            </Button>
          </span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
