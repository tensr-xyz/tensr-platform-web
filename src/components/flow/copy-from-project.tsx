'use client';

import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ChoiceSelect } from '@/components/ui/select';
import { flowJson } from '@/lib/flow-api';
import { showDatasetVersionUndoToast } from '@/lib/dataset-version-undo';
import {
  canPreviewMerge,
  copyableVariables,
  defaultIdPick,
  defaultMergeVariables,
  keepValidPicks,
  mergeReportLines,
  mergeRequestBody,
  mergeSourceChoices,
  toggleVariable,
  variablesHeading,
  type MergeIdOption,
  type MergeOptions,
  type MergeReport,
} from '@/lib/project-merge';

/** TEN-196 (Paper "TEN-196 · Sources · Copy from another project"): pull variables and tables from another project. */
export function CopyFromProject({
  projectId,
  projectName,
  projectNames,
  activeDatasetId,
  onChanged,
  onDone,
}: {
  projectId: string;
  projectName: string;
  projectNames: Record<string, string>;
  activeDatasetId?: string | null;
  onChanged: () => void;
  onDone: () => void;
}) {
  const choices = useMemo(
    () => mergeSourceChoices(projectNames, projectId),
    [projectNames, projectId]
  );
  const [sourceId, setSourceId] = useState('');
  const [options, setOptions] = useState<MergeOptions | null>(null);
  const [loading, setLoading] = useState(false);
  const [idKey, setIdKey] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [copyTables, setCopyTables] = useState(true);
  const [report, setReport] = useState<MergeReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const idPick: MergeIdOption | null =
    options?.id_options.find(option => option.key === idKey) || null;
  const copyable = copyableVariables(options?.variables, idPick);

  useEffect(() => {
    setOptions(null);
    setReport(null);
    setError(null);
    setIdKey('');
    setSelected([]);
    if (!sourceId) return;
    let cancelled = false;
    setLoading(true);
    void flowJson<MergeOptions & { ok?: boolean }>(
      `/api/projects/${projectId}/merge-options?source_project_id=${encodeURIComponent(sourceId)}`
    )
      .then(next => {
        if (cancelled) return;
        setOptions(next);
        const pick = defaultIdPick(next);
        setIdKey(pick?.key || '');
        setSelected(defaultMergeVariables(next.variables, pick));
      })
      .catch(err => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'The project did not load.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [projectId, sourceId]);

  useEffect(() => {
    setReport(null);
  }, [idKey, selected, copyTables]);

  const changeId = (key: string) => {
    setIdKey(key);
    const next = options?.id_options.find(option => option.key === key) || null;
    setSelected(current => keepValidPicks(current, options?.variables, next));
  };

  const run = (preview: boolean) => {
    if (!idPick || !sourceId) return;
    setBusy(true);
    setError(null);
    void flowJson<MergeReport>(`/api/projects/${projectId}/merge-from`, {
      method: 'POST',
      body: JSON.stringify(
        mergeRequestBody({
          sourceId,
          idPick,
          selected,
          allCount: copyable.length,
          copyTables,
          preview,
        })
      ),
    })
      .then(result => {
        if (preview) {
          setReport(result);
          return;
        }
        setReport(result);
        showDatasetVersionUndoToast({
          projectId,
          previousDatasetId: activeDatasetId || '',
          currentDatasetId: result.dataset_id,
          title: 'Copied into this project as a new version',
          onRestored: () => onChanged(),
        });
        onChanged();
      })
      .catch(err => setError(err instanceof Error ? err.message : 'The copy did not run.'))
      .finally(() => setBusy(false));
  };

  const sourceName = options?.source_name || choices.find(c => c.value === sourceId)?.label || '';
  const shown = mergeReportLines(report, sourceName);
  const saved = Boolean(report && !report.preview);
  const canPreview = canPreviewMerge({ sourceId, idPick, selected, busy });

  return (
    <>
      <DialogHeader>
        <DialogTitle>Copy from another project</DialogTitle>
        <DialogDescription>
          Bring variables and tables from another project into {projectName || 'this project'},
          matched on respondent. Saved as a new version, so nothing here is overwritten.
        </DialogDescription>
      </DialogHeader>
      <div className="flow-stack copy-project">
        <div className="copy-project-pickers">
          <label className="copy-project-field">
            <span>Copy from</span>
            <ChoiceSelect
              aria-label="Copy from"
              noun="project"
              value={sourceId}
              onValueChange={setSourceId}
              options={choices}
              placeholder={choices.length ? 'Pick a project' : 'No other projects'}
              disabled={!choices.length || saved}
            />
          </label>
          <label className="copy-project-field">
            <span>Match respondents on</span>
            <ChoiceSelect
              aria-label="Match respondents on"
              value={idKey}
              onValueChange={changeId}
              options={(options?.id_options || []).map(option => ({
                value: option.key,
                label: option.label,
              }))}
              placeholder={
                !options
                  ? 'Pick a project first'
                  : options.id_options.length
                    ? 'Pick the respondent ID'
                    : 'No shared respondent ID'
              }
              disabled={!options?.id_options.length || saved}
            />
          </label>
        </div>

        {loading ? <p className="flow-muted">Reading the project…</p> : null}

        {options && idPick ? (
          <div className="copy-project-vars">
            <div className="copy-project-vars-head">
              <span>{variablesHeading(selected.length, copyable.length)}</span>
              <Button
                type="button"
                className="copy-project-link"
                disabled={saved}
                onClick={() =>
                  setSelected(
                    selected.length === copyable.length
                      ? []
                      : defaultMergeVariables(options.variables, idPick)
                  )
                }
              >
                {selected.length === copyable.length ? 'Clear all' : 'Select all'}
              </Button>
            </div>
            <ul className="copy-project-list">
              {options.variables
                .filter(variable => variable.name !== idPick.source_key)
                .map(variable => (
                  <li key={variable.name} data-disabled={variable.already_here || undefined}>
                    <label>
                      <Checkbox
                        disabled={variable.already_here || saved}
                        checked={!variable.already_here && selected.includes(variable.name)}
                        onCheckedChange={checked =>
                          setSelected(current =>
                            toggleVariable(current, variable.name, checked === true)
                          )
                        }
                        aria-label={variable.label}
                      />
                      <span className="copy-project-label">{variable.label}</span>
                      {variable.already_here ? (
                        <span className="copy-project-note">Already in this project</span>
                      ) : null}
                    </label>
                  </li>
                ))}
            </ul>
          </div>
        ) : null}

        {options && idPick && options.tables_available > 0 ? (
          <label className="copy-project-tables">
            <Checkbox
              checked={copyTables}
              disabled={saved}
              onCheckedChange={checked => setCopyTables(checked === true)}
            />
            <span>
              <span className="copy-project-label">
                Also copy saved tables, with their settings
              </span>
              <span className="copy-project-note">
                Only tables whose questions all exist here after the copy.
              </span>
            </span>
          </label>
        ) : null}

        {error ? <p className="flow-error">{error}</p> : null}

        {shown ? (
          <div className="copy-project-report" role="status">
            <strong>{saved ? `Copied · ${shown.headline}` : shown.headline}</strong>
            {shown.lines.map(line => (
              <p key={line}>{line}</p>
            ))}
          </div>
        ) : null}

        <div className="copy-project-foot">
          <span className="flow-muted">
            {saved
              ? 'Undo is on the message that just appeared.'
              : 'Undo is offered once it is copied.'}
          </span>
          <div className="flow-row">
            {saved ? (
              <Button className="flow-btn primary" type="button" onClick={onDone}>
                Done
              </Button>
            ) : (
              <>
                <Button className="flow-btn" type="button" onClick={onDone}>
                  Cancel
                </Button>
                <Button
                  className="flow-btn"
                  type="button"
                  disabled={!canPreview}
                  onClick={() => run(true)}
                >
                  {busy && !report ? 'Checking…' : 'Show matched counts'}
                </Button>
                <Button
                  className="flow-btn primary"
                  type="button"
                  disabled={!report || busy}
                  onClick={() => run(false)}
                >
                  {busy && report ? 'Copying…' : 'Copy into this project'}
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
