'use client';

import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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
import {
  controlsFromSelection,
  exploreConfigFromSelection,
  filterSummary,
  choiceStyleOf,
  normalizePickerOptions,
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
export function ShareViewerPickerDialog({
  projectId,
  shareId,
  datasetId,
  currentControls,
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

  const toggleFilter = (column: string, type: ChoiceStyle | 'date', on: boolean) => {
    setSelection(previous => {
      const filters = { ...previous.filters };
      if (on) filters[column] = { column, type, hideFromViewers: false };
      else delete filters[column];
      const exploreHiddenColumns = previous.exploreHiddenColumns.filter(
        name => name !== column || on
      );
      return {
        ...previous,
        filters,
        exploreHiddenColumns,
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
    void flowJson(`/api/projects/${projectId}/shares/${shareId}/viewer-controls`, {
      method: 'PATCH',
      body: JSON.stringify({
        viewer_controls: controls,
        explore_mode: explore.explore_mode,
        explore_hidden_columns: explore.explore_hidden_columns,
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
            <div
              className="share-picker-loading"
              role="status"
              aria-live="polite"
              data-testid="share-picker-loading"
            >
              <span className="share-picker-loading-note">Loading the questions in your file…</span>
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
          {options && options.filters.some(filter => filter.type !== 'date') ? (
            <section aria-label="Variable shown" className="share-picker-section">
              <span className="share-label">Variable shown</span>
              <div className="share-picker-row">
                <span className="share-who">
                  <strong>Let viewers swap the question shown</strong>
                  <span>They pick another labelled question in place of this one</span>
                </span>
                <ChoiceSelect
                  className="share-picker-type"
                  aria-label="Question viewers can swap"
                  value={selection.variableSwapColumn}
                  options={swapChoices}
                  onValueChange={value =>
                    setSelection(previous => ({ ...previous, variableSwapColumn: value }))
                  }
                />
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
          {error ? <p className="flow-error">{error}</p> : null}
        </div>
        <div className="share-foot flow-modal-foot">
          <span className="share-foot-note">{options === null ? 'Loading…' : summary}</span>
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
