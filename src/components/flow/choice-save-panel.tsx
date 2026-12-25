'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { fetchAnalysisRun } from '@/lib/analysis-runs';
import { adoptDerivedDataset } from '@/lib/adopt-derived-dataset';
import { flowJson } from '@/lib/flow-api';
import { CHOICE_VARIABLE_GROUPS, type ChoiceVariableKey } from '@/lib/choice-roles';
import './choice-save-panel.css';

const SAVE_OPS = new Set(['maxdiff_hb', 'conjoint_hb']);

const C3_KINDS: ChoiceVariableKey[] = [
  'utilities_mean0',
  'utilities_mean0_max100',
  'utilities_mean0_mean100',
  'utilities_min0',
  'utilities_min0_max100',
  'utilities_min0_mean100',
  'coefficients',
  'preference_shares',
  'preference_shares_k',
  'rlh',
  'correct_predictions',
  'class_membership',
  'class_probabilities',
];

type SaveKind = ChoiceVariableKey | 'rlh_keep';

function text(value: unknown): string {
  return String(value ?? '').trim();
}

function list(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map(item => text(item)).filter(Boolean);
}

/** Copy the stored run columns onto the save body. Do not invent roles from the wording. */
export function choiceSaveBody(
  op: string,
  stored: Record<string, unknown> | null | undefined,
  kinds: SaveKind[],
  options: { kAlternatives: number; segments: number; rlhCutoff: number }
): Record<string, unknown> | null {
  if (!SAVE_OPS.has(op) || !kinds.length) return null;
  const body = stored && typeof stored === 'object' ? stored : {};
  const payload: Record<string, unknown> = {
    analysis_type: op,
    variables: kinds,
  };
  const respondent = text(body.respondent_column);
  if (respondent) payload.respondent_column = respondent;
  if (op === 'maxdiff_hb') {
    const best = text(body.best_column);
    const worst = text(body.worst_column);
    if (best) payload.best_column = best;
    if (worst) payload.worst_column = worst;
    const sets = list(body.set_columns);
    if (sets.length) payload.set_columns = sets;
    const items = list(body.items);
    if (items.length) payload.items = items;
  } else {
    const chosen = text(body.chosen_column);
    const task = text(body.task_column) || text(body.profile_id_column);
    if (chosen) payload.chosen_column = chosen;
    if (task) payload.task_column = task;
    const attributes = list(body.attribute_columns);
    if (attributes.length) payload.attribute_columns = attributes;
  }
  if (kinds.includes('preference_shares_k') && options.kAlternatives >= 2) {
    payload.k_alternatives = options.kAlternatives;
  }
  if (
    (kinds.includes('class_membership') || kinds.includes('class_probabilities')) &&
    options.segments >= 2
  ) {
    payload.n_classes = options.segments;
  }
  if ((kinds.includes('rlh') || kinds.includes('rlh_keep')) && options.rlhCutoff > 0) {
    payload.rlh_cutoff = options.rlhCutoff;
  }
  return payload;
}

function kindsFor(op: string): { value: SaveKind; label: string }[] {
  const itemsOnly = op !== 'maxdiff_hb';
  const options = CHOICE_VARIABLE_GROUPS.flatMap(group =>
    group.itemsOnly && itemsOnly ? [] : group.options
  ).filter(option => C3_KINDS.includes(option.value) || option.value === 'coefficients');
  return [...options, { value: 'rlh_keep', label: 'Keep people above the fit cutoff' }];
}

export function ChoiceSavePanel({ runId, datasetId }: { runId?: string; datasetId?: string }) {
  const [phase, setPhase] = useState<'idle' | 'loading' | 'ready' | 'hidden' | 'saving'>('idle');
  const [op, setOp] = useState('');
  const [fileId, setFileId] = useState('');
  const [stored, setStored] = useState<Record<string, unknown> | null>(null);
  const [kinds, setKinds] = useState<SaveKind[]>([]);
  const [note, setNote] = useState('');
  const [kAlternatives, setKAlternatives] = useState(4);
  const [segments, setSegments] = useState(2);
  const [rlhCutoff, setRlhCutoff] = useState(0.2);

  useEffect(() => {
    if (!runId) {
      setPhase('hidden');
      return;
    }
    let cancelled = false;
    setPhase('loading');
    setNote('');
    void fetchAnalysisRun(runId)
      .then(run => {
        if (cancelled) return;
        const nextOp = String(run?.op || '');
        if (!SAVE_OPS.has(nextOp)) {
          setPhase('hidden');
          return;
        }
        const body = run?.body && typeof run.body === 'object' ? run.body : {};
        const nextFile = text(datasetId) || text(run?.dataset_id);
        if (!nextFile) {
          setPhase('hidden');
          return;
        }
        setOp(nextOp);
        setFileId(nextFile);
        setStored(body);
        setKinds(kindsFor(nextOp).map(item => item.value));
        const classes = Number(body.n_classes);
        if (Number.isFinite(classes) && classes >= 2) setSegments(classes);
        setPhase('ready');
      })
      .catch(() => {
        if (!cancelled) {
          setOp('');
          setPhase('hidden');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [runId, datasetId]);

  const targetId = fileId || text(datasetId);

  if (phase === 'hidden' || phase === 'idle' || phase === 'loading') return null;

  const options = kindsFor(op);
  const save = async () => {
    if (!targetId) return;
    const payload = choiceSaveBody(op, stored, kinds, { kAlternatives, segments, rlhCutoff });
    if (!payload) {
      setNote('Pick at least one variable to save.');
      return;
    }
    setPhase('saving');
    setNote('Saving variables.');
    try {
      const saved = await flowJson<{
        dataset_id?: string;
        saved_variables?: unknown[];
        original_filename?: string;
      }>(`/datasets/${targetId}/choice-variables`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const id = text(saved.dataset_id);
      if (id) adoptDerivedDataset({ dataset_id: id, original_filename: saved.original_filename });
      const count = Array.isArray(saved.saved_variables)
        ? saved.saved_variables.length
        : kinds.length;
      setNote(
        count === 1
          ? 'Saved 1 variable. Open Responses to see it.'
          : `Saved ${count} variables. Open Responses to see them.`
      );
      setPhase('ready');
    } catch (error) {
      setNote(error instanceof Error ? error.message : 'The variables were not saved.');
      setPhase('ready');
    }
  };

  return (
    <section className="choice-save-panel" data-testid="choice-save-panel">
      <h3 className="choice-save-title">Save as variables</h3>
      <p className="choice-save-copy">
        Adds each person&apos;s utilities, shares, fit and segment to a copy of the file. Open
        Responses to read them.
      </p>
      <div className="choice-save-options">
        {options.map(option => (
          <label key={option.value} className="choice-save-option">
            <Checkbox
              checked={kinds.includes(option.value)}
              onCheckedChange={checked =>
                setKinds(current =>
                  checked === true
                    ? [...current.filter(key => key !== option.value), option.value]
                    : current.filter(key => key !== option.value)
                )
              }
            />
            {option.label}
          </label>
        ))}
      </div>
      {op === 'maxdiff_hb' ? (
        <label className="choice-save-field">
          Alternatives shown together
          <Input
            type="number"
            min={2}
            max={50}
            value={kAlternatives}
            onChange={event => setKAlternatives(Number(event.target.value) || 2)}
          />
        </label>
      ) : null}
      <label className="choice-save-field">
        Segments
        <Input
          type="number"
          min={2}
          max={8}
          value={segments}
          onChange={event => setSegments(Number(event.target.value) || 2)}
        />
      </label>
      <label className="choice-save-field">
        Fit cutoff
        <Input
          type="number"
          min={0}
          max={1}
          step={0.05}
          value={rlhCutoff}
          onChange={event => setRlhCutoff(Number(event.target.value) || 0)}
        />
      </label>
      <Button
        type="button"
        className="choice-save-button"
        disabled={phase === 'saving'}
        onClick={() => void save()}
      >
        Save variables
      </Button>
      {note ? <p className="choice-save-note">{note}</p> : null}
    </section>
  );
}
