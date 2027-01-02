'use client';
import { Loader } from '@/components/molecules/loading';

import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { flowJson, saveFailureMessage } from '@/lib/flow-api';
import { type OutlineQuestion } from '@/lib/flow-columns';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { ChoiceSelect } from '@/components/ui/select';
import { showDatasetVersionUndoToast } from '@/lib/dataset-version-undo';
import { projectQueryKeys } from '@/lib/project-query-cache';
import {
  answerRows,
  applyPastedLabels,
  combineEdit,
  flattenEdit,
  hasValueAttributeEdit,
  isGridStructure,
  pasteSummary,
  rankingBaseNote,
  rankingRows,
  restructureProblem,
  splitEdit,
  structureEdit,
  unlabelledCount,
  valueAttributeEdit,
  type AnswerRow,
  type PasteResult,
  type RankingPayload,
  type SetEditBody,
  type StructureOption,
  type ValuesPayload,
} from '@/lib/question-settings';

type Panel = null | 'split' | 'combine';

/** Details drawer: a question's structure, answer labels, what counts, and split / combine / flatten. */
export function QuestionSettingsDrawer({
  datasetId,
  projectId,
  question,
  itemLabels,
  otherSets,
  onClose,
  onChanged,
}: {
  datasetId: string;
  projectId: string;
  question: OutlineQuestion;
  /** Item labels in column order, for a set. */
  itemLabels: string[];
  /** The other sets in the outline that this question can be combined with. */
  otherSets: OutlineQuestion[];
  onClose: () => void;
  onChanged?: () => void;
}) {
  const queryClient = useQueryClient();
  const isSet = question.columns.length > 1;
  const setRef = String(question.key);
  const answerColumn = isSet ? '' : question.measureColumn || question.columns[0] || '';

  const structures = useQuery({
    queryKey: ['question-structures', datasetId],
    queryFn: () =>
      flowJson<{ structures: StructureOption[]; current?: Record<string, string> }>(
        `/datasets/${datasetId}/question-structures`
      ),
    enabled: isSet && Boolean(datasetId),
    staleTime: 0,
  });
  // One question edits its own answers; a set edits the answers its items share.
  const answersUrl = isSet
    ? `/datasets/${datasetId}/question-structures/${encodeURIComponent(setRef)}/answers`
    : `/datasets/${datasetId}/columns/${encodeURIComponent(answerColumn)}/value-attributes`;
  const values = useQuery({
    queryKey: ['question-values', datasetId, isSet ? `set:${setRef}` : answerColumn],
    queryFn: () =>
      flowJson<ValuesPayload>(
        isSet
          ? answersUrl
          : `/datasets/${datasetId}/columns/${encodeURIComponent(answerColumn)}/values`
      ),
    enabled: (isSet || Boolean(answerColumn)) && Boolean(datasetId),
    staleTime: 0,
  });
  const canEditAnswers = isSet ? values.data?.shared === true : Boolean(answerColumn);

  const options = structures.data?.structures || [];
  const currentStructure = structures.data?.current?.[setRef] || '';
  const ranking = useQuery({
    queryKey: ['question-ranking', datasetId, setRef],
    queryFn: () =>
      flowJson<RankingPayload>(
        `/datasets/${datasetId}/question-structures/${encodeURIComponent(setRef)}/ranking`
      ),
    enabled: isSet && currentStructure === 'ranking' && Boolean(datasetId),
    staleTime: 0,
  });
  const rankRows = rankingRows(ranking.data);
  const [structure, setStructure] = useState('');
  const picked = structure || currentStructure;
  const pickedOption = options.find(option => option.id === picked);

  const original = useMemo(() => answerRows(values.data), [values.data]);
  const [rows, setRows] = useState<AnswerRow[]>([]);
  useEffect(() => setRows(original), [original]);

  const [panel, setPanel] = useState<Panel>(null);
  const [name, setName] = useState('');
  const [chosen, setChosen] = useState<string[]>([]);
  const [asGrid, setAsGrid] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [pasteNote, setPasteNote] = useState('');
  const [remapAsk, setRemapAsk] = useState<{ audiences: string[]; tables: string[] } | null>(null);
  const [treatAsWave, setTreatAsWave] = useState(false);
  const [waveOrder, setWaveOrder] = useState<string[]>([]);
  const waveColumn = answerColumn || question.columns[0] || '';

  const treatAsWaveQuery = useQuery({
    queryKey: ['treat-as-wave', datasetId, waveColumn],
    queryFn: () =>
      flowJson<{ treat_as_wave?: boolean; wave_order?: string[] }>(
        `/datasets/${datasetId}/columns/${encodeURIComponent(waveColumn)}/treat-as-wave`
      ),
    enabled: Boolean(datasetId && waveColumn),
    staleTime: 0,
  });
  useEffect(() => {
    setTreatAsWave(Boolean(treatAsWaveQuery.data?.treat_as_wave));
    setWaveOrder(
      Array.isArray(treatAsWaveQuery.data?.wave_order) ? treatAsWaveQuery.data.wave_order : []
    );
  }, [treatAsWaveQuery.data?.treat_as_wave, treatAsWaveQuery.data?.wave_order]);

  const grid = isGridStructure(currentStructure);
  const valueEdit = valueAttributeEdit(original, rows);
  const structureChanged = Boolean(structure && structure !== currentStructure);
  const treatAsWaveChanged =
    treatAsWaveQuery.isSuccess &&
    (treatAsWave !== Boolean(treatAsWaveQuery.data?.treat_as_wave) ||
      waveOrder.join('\0') !== (treatAsWaveQuery.data?.wave_order || []).join('\0'));
  const dirty = structureChanged || hasValueAttributeEdit(valueEdit) || treatAsWaveChanged;
  const unlabelled = unlabelledCount(rows);

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: projectQueryKeys.columns(datasetId) });
    onChanged?.();
  };

  const sendSetEdit = (body: SetEditBody) =>
    flowJson(`/datasets/${datasetId}/variable-sets/edit`, {
      method: 'POST',
      body: JSON.stringify(body),
    });

  const run = (work: () => Promise<unknown>, fallback: string) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    work()
      .then(result => {
        if (result !== 'stay') onClose();
      })
      .catch(err => setError(saveFailureMessage(err, fallback)))
      .finally(() => setBusy(false));
  };

  const save = () =>
    run(async () => {
      if (structureChanged) {
        await sendSetEdit(structureEdit(setRef, structure));
        refresh();
      }
      if (treatAsWaveChanged && waveColumn) {
        await flowJson(
          `/datasets/${datasetId}/columns/${encodeURIComponent(waveColumn)}/treat-as-wave`,
          {
            method: 'PUT',
            body: JSON.stringify({ enabled: treatAsWave, wave_order: waveOrder }),
          }
        );
        void queryClient.invalidateQueries({ queryKey: ['treat-as-wave', datasetId, waveColumn] });
        refresh();
      }
      if (hasValueAttributeEdit(valueEdit) && canEditAnswers) {
        if (Object.keys(valueEdit.codes).length && !remapAsk) {
          const preview = await flowJson<{
            will_remap?: { audiences?: string[]; tables?: string[] };
            unmatched?: { reason?: string }[];
          }>(answersUrl, {
            method: 'POST',
            body: JSON.stringify({ ...valueEdit, apply: false }),
          });
          if (preview.unmatched?.length) {
            throw new Error(preview.unmatched[0]?.reason || 'That code cannot be changed.');
          }
          setRemapAsk({
            audiences: preview.will_remap?.audiences || [],
            tables: preview.will_remap?.tables || [],
          });
          return 'stay';
        }
        const saved = await flowJson<{ dataset_id?: string }>(answersUrl, {
          method: 'POST',
          body: JSON.stringify({ ...valueEdit, apply: true }),
        });
        const nextId = String(saved.dataset_id || '');
        if (!nextId || nextId === datasetId)
          throw new Error('Answers were not saved as a new version.');
        await flowJson(`/api/projects/${projectId}`, {
          method: 'PATCH',
          body: JSON.stringify({ active_dataset_id: nextId }),
        });
        showDatasetVersionUndoToast({
          projectId,
          previousDatasetId: datasetId,
          currentDatasetId: nextId,
          title: 'Answers saved as a new version',
          onRestored: () => refresh(),
        });
        refresh();
      }
    }, 'Those changes were not saved, so nothing changed. Try again in a moment.');

  /** Read pasted code and label lines. Nothing is saved until Save changes. */
  const readPaste = () => {
    if (busy || !pasteText.trim() || !canEditAnswers) return;
    setBusy(true);
    setError(null);
    flowJson<PasteResult>(answersUrl, {
      method: 'POST',
      body: JSON.stringify({ paste: pasteText, apply: false }),
    })
      .then(result => {
        setRows(current => applyPastedLabels(current, result));
        setPasteNote(pasteSummary(result));
      })
      .catch(err => setError(err instanceof Error ? err.message : 'Could not read that paste.'))
      .finally(() => setBusy(false));
  };

  const restructure = (body: SetEditBody) =>
    run(async () => {
      await sendSetEdit(body);
      refresh();
    }, 'Could not change that question.');

  const problem =
    panel === 'split'
      ? restructureProblem('split', { name, picked: chosen, grid })
      : panel === 'combine'
        ? restructureProblem('combine', { name, picked: chosen, grid: false })
        : '';

  const toggle = (key: string, on: boolean) =>
    setChosen(current => (on ? [...current, key] : current.filter(item => item !== key)));
  const open = (next: Panel) => {
    setPanel(current => (current === next ? null : next));
    setName('');
    setChosen([]);
    setAsGrid(false);
    setError(null);
  };

  const columnLabel = (index: number) => itemLabels[index] || `Item ${index + 1}`;

  return (
    <div className="audience-scrim">
      <div className="audience-drawer" role="dialog" aria-label={`Settings for ${question.label}`}>
        <header className="audience-drawer-head">
          <div>
            <h2>Question settings</h2>
            <p>
              {question.label}
              {isSet ? ` · ${question.columns.length} items` : ''}. Saved as a new version of the
              data.
            </p>
          </div>
          <Button
            type="button"
            className="flow-btn audience-close"
            aria-label="Close"
            onClick={onClose}
          >
            ×
          </Button>
        </header>
        <div className="audience-drawer-body">
          {isSet ? (
            <div className="audience-field">
              <span>Structure · how tables and tests treat this question</span>
              <ChoiceSelect
                aria-label="Structure"
                value={picked}
                placeholder={structures.isLoading ? 'Fetching…' : 'Choose a structure'}
                options={options.map(option => ({ value: option.id, label: option.label }))}
                onValueChange={setStructure}
              />
              {pickedOption ? <span>{pickedOption.help}</span> : null}
            </div>
          ) : null}
          {waveColumn ? (
            <label className="audience-field question-settings-wave">
              <span>Treat as wave in tests</span>
              <span className="question-settings-wave-row">
                <Checkbox
                  checked={treatAsWave}
                  onCheckedChange={checked => setTreatAsWave(checked === true)}
                  aria-label="Treat as wave in tests"
                />
                <span>
                  Tables that banner by this question compare each wave to the previous one, with
                  arrows for significant changes.
                </span>
              </span>
            </label>
          ) : null}
          {waveColumn && treatAsWave && rows.length ? (
            <div className="audience-field question-settings-wave-order">
              <span>Wave order</span>
              {(waveOrder.length ? waveOrder : rows.map(row => row.code)).map(
                (code, index, list) => {
                  const row = rows.find(item => item.code === code);
                  return (
                    <span key={code} className="question-settings-wave-row">
                      <span>{row?.label || code}</span>
                      <Button
                        type="button"
                        className="flow-btn"
                        aria-label={`Move ${row?.label || code} earlier`}
                        disabled={index === 0}
                        onClick={() =>
                          setWaveOrder(() => {
                            const next = [...list];
                            [next[index - 1], next[index]] = [next[index], next[index - 1]];
                            return next;
                          })
                        }
                      >
                        Earlier
                      </Button>
                      <Button
                        type="button"
                        className="flow-btn"
                        aria-label={`Move ${row?.label || code} later`}
                        disabled={index === list.length - 1}
                        onClick={() =>
                          setWaveOrder(() => {
                            const next = [...list];
                            [next[index + 1], next[index]] = [next[index], next[index + 1]];
                            return next;
                          })
                        }
                      >
                        Later
                      </Button>
                    </span>
                  );
                }
              )}
            </div>
          ) : null}
          {isSet && currentStructure === 'ranking' ? (
            <div className="question-settings-answers">
              <div className="question-settings-head">
                <span>Average rank · 1 is best</span>
              </div>
              {ranking.isLoading ? <Loader centered size="sm" message="Loading ranks" /> : null}
              {ranking.isError ? <p role="alert">The ranks could not be read.</p> : null}
              {rankRows.length ? (
                <div className="question-settings-table" role="table" aria-label="Average rank">
                  <div className="question-settings-row ranking head" role="row">
                    <span>Item</span>
                    <span className="num">Average</span>
                    <span className="num">First</span>
                    <span className="num">Top 2</span>
                    <span className="num">Top 3</span>
                  </div>
                  {rankRows.map(row => (
                    <div key={row.label} className="question-settings-row ranking" role="row">
                      <span>{row.label}</span>
                      <span className="num">{row.average}</span>
                      <span className="num">{row.first}</span>
                      <span className="num">{row.topTwo}</span>
                      <span className="num">{row.topThree}</span>
                    </div>
                  ))}
                </div>
              ) : null}
              {ranking.data ? <p className="flow-muted">{rankingBaseNote(ranking.data)}</p> : null}
            </div>
          ) : null}
          {canEditAnswers ? (
            <div className="question-settings-answers">
              <div className="question-settings-head">
                <span>
                  {isSet
                    ? `Answers shared by all ${question.columns.length} items · label, and whether it counts`
                    : 'Answers · label, and whether it counts'}
                </span>
                <Button
                  type="button"
                  className="question-settings-link"
                  aria-expanded={pasteOpen}
                  onClick={() => setPasteOpen(open => !open)}
                >
                  Paste labels
                </Button>
              </div>
              {pasteOpen ? (
                <div className="question-settings-panel">
                  <span>Paste one answer per line: the code, then its label.</span>
                  <Textarea
                    className="question-settings-paste"
                    aria-label="Pasted labels"
                    rows={5}
                    value={pasteText}
                    onChange={event => setPasteText(event.target.value)}
                  />
                  <div className="question-settings-actions">
                    <Button
                      type="button"
                      className="flow-btn"
                      disabled={busy || !pasteText.trim()}
                      onClick={readPaste}
                    >
                      Use these labels
                    </Button>
                  </div>
                  {pasteNote ? <span className="flow-muted">{pasteNote}</span> : null}
                </div>
              ) : null}
              {values.isLoading ? <Loader centered size="sm" message="Loading answers" /> : null}
              {values.isError ? <p role="alert">The answers could not be loaded.</p> : null}
              {rows.length ? (
                <div className="question-settings-table" role="table" aria-label="Answers">
                  <div className="question-settings-row head" role="row">
                    <span>Code</span>
                    <span>Label</span>
                    <span className="num">People</span>
                    <span className="num">Counts</span>
                  </div>
                  {rows.map(row => (
                    <div
                      key={row.originalCode || row.code}
                      className="question-settings-row"
                      role="row"
                    >
                      {isSet ? (
                        <span className="flow-muted">{row.code}</span>
                      ) : (
                        <Input
                          aria-label={`Code for answer ${row.originalCode || row.code}`}
                          value={row.code}
                          onChange={event =>
                            setRows(current =>
                              current.map(item =>
                                (item.originalCode || item.code) === (row.originalCode || row.code)
                                  ? { ...item, code: event.target.value }
                                  : item
                              )
                            )
                          }
                        />
                      )}
                      <Input
                        aria-label={`Label for answer ${row.code}`}
                        value={row.label}
                        placeholder="No label"
                        onChange={event =>
                          setRows(current =>
                            current.map(item =>
                              item.code === row.code ? { ...item, label: event.target.value } : item
                            )
                          )
                        }
                      />
                      <span className="num">
                        {row.people === null ? '' : row.people.toLocaleString()}
                      </span>
                      <label className="num question-settings-counts">
                        <Checkbox
                          checked={!row.missing}
                          aria-label={`Count ${row.label || `answer ${row.code}`}`}
                          onCheckedChange={value =>
                            setRows(current =>
                              current.map(item =>
                                item.code === row.code ? { ...item, missing: value !== true } : item
                              )
                            )
                          }
                        />
                        <span className={row.missing ? 'is-missing' : undefined}>
                          {row.missing ? 'Missing' : 'Counted'}
                        </span>
                      </label>
                    </div>
                  ))}
                </div>
              ) : null}
              <p className="flow-muted">
                {unlabelled
                  ? `${unlabelled} ${unlabelled === 1 ? 'answer has' : 'answers have'} no label yet. `
                  : ''}
                Missing answers leave the base of every table and test.
              </p>
            </div>
          ) : null}
          {isSet ? (
            <div className="audience-field">
              <span>Restructure · saved as a new version of the sets</span>
              <div className="question-settings-actions">
                <Button
                  type="button"
                  className="flow-btn"
                  aria-pressed={panel === 'split'}
                  onClick={() => open('split')}
                >
                  Split
                </Button>
                <Button
                  type="button"
                  className="flow-btn"
                  aria-pressed={panel === 'combine'}
                  disabled={!otherSets.length}
                  onClick={() => open('combine')}
                >
                  Combine with…
                </Button>
                <Button
                  type="button"
                  className="flow-btn"
                  disabled={!grid || busy}
                  onClick={() => restructure(flattenEdit(setRef))}
                >
                  Flatten grid
                </Button>
              </div>
              {panel === 'split' ? (
                grid ? (
                  <div className="question-settings-panel">
                    <span>Split this grid into one question per…</span>
                    <div className="question-settings-actions">
                      <Button
                        type="button"
                        className="flow-btn"
                        disabled={busy}
                        onClick={() => restructure(splitEdit(setRef, { by: 'rows' }))}
                      >
                        Row
                      </Button>
                      <Button
                        type="button"
                        className="flow-btn"
                        disabled={busy}
                        onClick={() => restructure(splitEdit(setRef, { by: 'columns' }))}
                      >
                        Column
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="question-settings-panel">
                    <span>Move these items into a new question. The rest stay together.</span>
                    <Input
                      aria-label="Name of the new question"
                      placeholder="Name of the new question"
                      value={name}
                      onChange={event => setName(event.target.value)}
                    />
                    {question.columns.map((column, index) => (
                      <label key={column} className="question-settings-pick">
                        <Checkbox
                          checked={chosen.includes(column)}
                          onCheckedChange={value => toggle(column, value === true)}
                        />
                        <span>{columnLabel(index)}</span>
                      </label>
                    ))}
                    {problem ? <span className="flow-muted">{problem}</span> : null}
                    <Button
                      type="button"
                      className="flow-btn primary"
                      disabled={busy || Boolean(problem)}
                      onClick={() => restructure(splitEdit(setRef, { name, columns: chosen }))}
                    >
                      Split
                    </Button>
                  </div>
                )
              ) : null}
              {panel === 'combine' ? (
                <div className="question-settings-panel">
                  <span>Combine {question.label} with…</span>
                  {otherSets.map(other => (
                    <label key={other.key} className="question-settings-pick">
                      <Checkbox
                        checked={chosen.includes(other.key)}
                        onCheckedChange={value => toggle(other.key, value === true)}
                      />
                      <span>{other.label}</span>
                    </label>
                  ))}
                  <Input
                    aria-label="Name of the combined question"
                    placeholder="Name of the combined question"
                    value={name}
                    onChange={event => setName(event.target.value)}
                  />
                  <label className="question-settings-pick">
                    <Checkbox
                      checked={asGrid}
                      onCheckedChange={value => setAsGrid(value === true)}
                    />
                    <span>Combine as a grid: one row per question</span>
                  </label>
                  {problem ? <span className="flow-muted">{problem}</span> : null}
                  <Button
                    type="button"
                    className="flow-btn primary"
                    disabled={busy || Boolean(problem)}
                    onClick={() => restructure(combineEdit([setRef, ...chosen], name, asGrid))}
                  >
                    Combine
                  </Button>
                </div>
              ) : null}
            </div>
          ) : null}
          {error ? <p role="alert">{error}</p> : null}
        </div>
        <footer className="audience-footer">
          <p className="audience-try">
            {isSet
              ? 'Codes in the data stay as they are. Only labels and what counts change.'
              : 'Changing a code recodes the data. Saved filters, audiences and tables that used the old code are remapped.'}
          </p>
          {remapAsk ? (
            <div role="dialog" aria-label="Confirm code remap">
              <p>These saved filters will be remapped to the new code:</p>
              <ul>
                {remapAsk.audiences.map(name => (
                  <li key={`audience-${name}`}>Audience · {name}</li>
                ))}
                {remapAsk.tables.map(name => (
                  <li key={`table-${name}`}>Table · {name}</li>
                ))}
                {!remapAsk.audiences.length && !remapAsk.tables.length ? (
                  <li>No saved audience or table uses this code.</li>
                ) : null}
              </ul>
              <Button
                type="button"
                className="flow-btn primary"
                disabled={busy}
                onClick={() => save()}
              >
                Save and remap
              </Button>
            </div>
          ) : null}
          <div className="audience-footer-actions">
            <Button type="button" className="flow-btn" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="button"
              className="flow-btn primary"
              disabled={busy || !dirty}
              onClick={save}
            >
              {busy ? 'Saving…' : 'Save changes'}
            </Button>
          </div>
        </footer>
      </div>
    </div>
  );
}
