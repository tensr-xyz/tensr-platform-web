'use client';

import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ChoiceSelect } from '@/components/ui/select';
import { flowJson } from '@/lib/flow-api';
import {
  MONTHS,
  VARIABLE_TOOL_GROUPS,
  WEEK_STARTS,
  addLabel,
  addedNote,
  defaultOptions,
  isDateTool,
  makesOneVariable,
  newVariableProblem,
  newVariableRequest,
  previewLabels,
  questionLabel,
  questionOptionLabels,
  questionsFor,
  type QuestionChoice,
  type VariableOptions,
  type VariableTool,
} from '@/lib/new-variable';

type CreatedResult = {
  dataset_id?: string;
  created?: { name: string; label: string }[];
  notes?: string[];
};

const TOOL_HINT: Partial<Record<VariableTool, string>> = {
  center: 'Take each answer away from the average.',
  standardize: 'How far each answer is from the average, in standard deviations.',
  rank: 'The place of each answer, lowest first.',
  unit_interval: 'Rescale so the lowest answer is 0 and the highest is 1.',
  case_shares: 'Each answer as a share of the respondent\u2019s total across the questions.',
  midpoints: 'Read a number from labels such as 25\u201334 or $50,000 to $74,999.',
  first_value: 'The first answer each respondent gave across the questions.',
  last_value: 'The last answer each respondent gave across the questions.',
  count_selected: 'How many of the questions each respondent picked.',
  one_of: 'For questions where only one can be picked, the one that was.',
  combinations: 'One category for each combination of answers.',
  combine_mentions:
    'First mention plus other mentions into one set of yes/no columns, matched by answer labels.',
  chaid_combine: 'Merge categories that look the same on a second question (CHAID by pattern).',
  rebase_to_net: 'Copies where respondents who picked nothing become missing, so the NET is 100%.',
};

const NO_WEIGHTS: string[] = [];

/** Responses overlay: add variables made from existing ones (TEN-162 artboard). */
export function NewVariableDialog({
  datasetId,
  questions,
  weightNames = NO_WEIGHTS,
  open,
  onOpenChange,
  onApplied,
}: {
  datasetId?: string;
  questions: QuestionChoice[];
  /** Weight columns: never offered as an input. */
  weightNames?: string[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onApplied?: (datasetId: string, note: string) => void;
}) {
  const [tool, setTool] = useState<VariableTool>('log');
  const [picked, setPicked] = useState<string[]>([]);
  const [options, setOptions] = useState<VariableOptions>(defaultOptions);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setTool('log');
    setPicked([]);
    setOptions(defaultOptions());
    setError('');
    setBusy(false);
  }, [open]);

  const offered = useMemo(
    () => questionsFor(tool, questions, weightNames),
    [tool, questions, weightNames]
  );
  const optionLabels = useMemo(() => questionOptionLabels(offered), [offered]);
  const visiblePicked = picked.filter(name => offered.some(question => question.name === name));
  const labelOf = (name: string) => {
    const question = questions.find(item => item.name === name);
    return question ? questionLabel(question) : name;
  };
  const problem = newVariableProblem(tool, visiblePicked, options);
  const labels = previewLabels(tool, visiblePicked.map(labelOf), options);
  const dateTool = isDateTool(tool);
  const hint = TOOL_HINT[tool] || '';

  function patch(next: Partial<VariableOptions>) {
    setOptions(current => ({ ...current, ...next }));
    setError('');
  }

  function choose(next: VariableTool) {
    setTool(next);
    setError('');
    // A date tool and a number tool offer different questions, so drop picks that no longer apply.
    const allowed = new Set(questionsFor(next, questions).map(question => question.name));
    setPicked(current => {
      const kept = current.filter(name => allowed.has(name));
      if (
        (isDateTool(next) && kept.length > 1 && next === 'date_contrast') ||
        (next === 'chaid_combine' && kept.length > 1)
      ) {
        return kept.slice(0, 1);
      }
      return kept;
    });
    if (next !== 'chaid_combine') {
      setOptions(current => ({ ...current, basedOn: '' }));
    }
  }

  function toggle(name: string) {
    setError('');
    setPicked(current => {
      if (current.includes(name)) return current.filter(item => item !== name);
      return tool === 'date_contrast' || tool === 'chaid_combine' ? [name] : [...current, name];
    });
  }

  async function add() {
    if (!datasetId || busy || problem) return;
    setBusy(true);
    setError('');
    try {
      const saved = await flowJson<CreatedResult>(`/datasets/${datasetId}/create-variables`, {
        method: 'POST',
        body: JSON.stringify(newVariableRequest(tool, visiblePicked, options)),
      });
      const next = String(saved.dataset_id || '');
      const made = (saved.created || []).map(item => item.label).filter(Boolean);
      onOpenChange(false);
      if (next) onApplied?.(next, addedNote(made.length ? made : labels));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add the variables.');
    } finally {
      setBusy(false);
    }
  }

  const count = labels.length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="new-variable-dialog"
        aria-describedby="new-variable-copy"
        aria-busy={busy}
      >
        <p className="merge-small-eyebrow">Responses → New variable</p>
        <DialogTitle className="merge-small-title">New variable</DialogTitle>
        <DialogDescription id="new-variable-copy" className="merge-small-question">
          {hint || 'Make new variables from the questions you pick. The originals stay.'}
        </DialogDescription>

        <div className="new-variable-tools" role="group" aria-label="Make">
          {VARIABLE_TOOL_GROUPS.map(group => (
            <div key={group.label} className="new-variable-tool-row">
              <span className="new-variable-tool-group">{group.label}</span>
              {group.tools.map(item => (
                <Button
                  key={item.value}
                  type="button"
                  className="new-variable-chip"
                  data-active={tool === item.value}
                  aria-pressed={tool === item.value}
                  onClick={() => choose(item.value)}
                >
                  {item.label}
                </Button>
              ))}
            </div>
          ))}
        </div>

        <p className="new-variable-heading">{dateTool ? 'Date' : 'From'}</p>
        <ul className="new-variable-questions" aria-label="Questions">
          {offered.map(question => {
            const id = `new-variable-${question.name}`;
            return (
              <li key={question.name}>
                <label htmlFor={id}>
                  <Checkbox
                    id={id}
                    checked={picked.includes(question.name)}
                    onCheckedChange={() => toggle(question.name)}
                  />
                  <span className="new-variable-question">
                    {optionLabels[question.name] || questionLabel(question)}
                  </span>
                </label>
              </li>
            );
          })}
          {!offered.length ? (
            <li className="merge-small-empty">No questions in this file yet.</li>
          ) : null}
        </ul>

        {['center', 'standardize', 'rank', 'unit_interval'].includes(tool) ? (
          <div className="new-variable-option" role="group" aria-label="Compare across">
            <Button
              type="button"
              className="new-variable-chip"
              data-active={options.scope === 'variable'}
              aria-pressed={options.scope === 'variable'}
              onClick={() => patch({ scope: 'variable' })}
            >
              Across respondents
            </Button>
            <Button
              type="button"
              className="new-variable-chip"
              data-active={options.scope === 'case'}
              aria-pressed={options.scope === 'case'}
              onClick={() => patch({ scope: 'case' })}
            >
              Within each respondent
            </Button>
          </div>
        ) : null}

        {tool === 'set_missing' ? (
          <div className="new-variable-option">
            <span>Set to missing when above</span>
            <Input
              className="new-variable-number"
              aria-label="Above"
              inputMode="decimal"
              value={options.above}
              onChange={event => patch({ above: event.target.value })}
            />
            <span>or below</span>
            <Input
              className="new-variable-number"
              aria-label="Below"
              inputMode="decimal"
              value={options.below}
              onChange={event => patch({ below: event.target.value })}
            />
          </div>
        ) : null}

        {tool === 'cap' ? (
          <div className="new-variable-option">
            <span>Cap values above</span>
            <Input
              className="new-variable-number"
              aria-label="Top limit"
              inputMode="decimal"
              value={options.high}
              onChange={event => patch({ high: event.target.value })}
            />
            <span>and raise values below</span>
            <Input
              className="new-variable-number"
              aria-label="Bottom limit"
              inputMode="decimal"
              value={options.low}
              onChange={event => patch({ low: event.target.value })}
            />
          </div>
        ) : null}

        {tool === 'top_k' || tool === 'bottom_k' ? (
          <div className="new-variable-option">
            <span>{tool === 'top_k' ? 'Top' : 'Bottom'}</span>
            <Input
              className="new-variable-number"
              aria-label="How many answers"
              inputMode="numeric"
              value={options.k}
              onChange={event => patch({ k: event.target.value })}
            />
            <span>answers on each scale count as the box</span>
          </div>
        ) : null}

        {tool === 'chaid_combine' ? (
          <div className="new-variable-option" role="group" aria-label="Combine by pattern">
            <span>Based on</span>
            <ChoiceSelect
              className="new-variable-select"
              aria-label="Based on"
              value={options.basedOn}
              placeholder="Pick a question"
              options={offered
                .filter(question => question.name !== visiblePicked[0])
                .map(question => ({
                  value: question.name,
                  label: optionLabels[question.name] || questionLabel(question),
                }))}
              onValueChange={value => patch({ basedOn: value })}
            />
            <span>Allow</span>
            <ChoiceSelect
              className="new-variable-select"
              aria-label="Combine mode"
              value={options.chaidMode}
              options={[
                { value: 'any', label: 'Any categories' },
                { value: 'adjacent', label: 'Adjacent only' },
              ]}
              onValueChange={value => patch({ chaidMode: value as VariableOptions['chaidMode'] })}
            />
          </div>
        ) : null}

        {tool === 'date_period' ? (
          <div className="new-variable-option">
            <span>Group by</span>
            <ChoiceSelect
              className="new-variable-select"
              aria-label="Period"
              value={options.period}
              options={[
                { value: 'week', label: 'Week' },
                { value: 'month', label: 'Month' },
                { value: 'quarter', label: 'Quarter' },
                { value: 'year', label: 'Year' },
              ]}
              onValueChange={value => patch({ period: value as VariableOptions['period'] })}
            />
            {options.period === 'week' ? (
              <>
                <span>starting</span>
                <ChoiceSelect
                  className="new-variable-select"
                  aria-label="Week starts on"
                  value={options.weekStart}
                  options={WEEK_STARTS.map(day => ({ value: day, label: day }))}
                  onValueChange={value => patch({ weekStart: value })}
                />
              </>
            ) : null}
            {options.period === 'quarter' || options.period === 'year' ? (
              <>
                <span>year starts in</span>
                <ChoiceSelect
                  className="new-variable-select"
                  aria-label="Year starts in"
                  value={options.yearStartMonth}
                  options={MONTHS.map(month => ({ value: month, label: month }))}
                  onValueChange={value => patch({ yearStartMonth: value })}
                />
              </>
            ) : null}
          </div>
        ) : null}

        {tool === 'date_contrast' ? (
          <div className="new-variable-ranges" aria-label="Date ranges">
            {options.ranges.map((range, index) => (
              <div key={index} className="new-variable-range">
                <Input
                  aria-label={`Range ${index + 1} name`}
                  placeholder={`Range ${index + 1}`}
                  value={range.label}
                  onChange={event =>
                    patch({
                      ranges: options.ranges.map((item, at) =>
                        at === index ? { ...item, label: event.target.value } : item
                      ),
                    })
                  }
                />
                <Input
                  type="date"
                  aria-label={`Range ${index + 1} start`}
                  value={range.start}
                  onChange={event =>
                    patch({
                      ranges: options.ranges.map((item, at) =>
                        at === index ? { ...item, start: event.target.value } : item
                      ),
                    })
                  }
                />
                <span>to</span>
                <Input
                  type="date"
                  aria-label={`Range ${index + 1} end`}
                  value={range.end}
                  onChange={event =>
                    patch({
                      ranges: options.ranges.map((item, at) =>
                        at === index ? { ...item, end: event.target.value } : item
                      ),
                    })
                  }
                />
              </div>
            ))}
            <Button
              type="button"
              className="new-variable-link"
              onClick={() =>
                patch({ ranges: [...options.ranges, { label: '', start: '', end: '' }] })
              }
            >
              + Add a range
            </Button>
          </div>
        ) : null}

        {tool === 'date_shift' ? (
          <div className="new-variable-option">
            <span>Add</span>
            <Input
              className="new-variable-number"
              aria-label="Amount"
              inputMode="decimal"
              value={options.amount}
              onChange={event => patch({ amount: event.target.value })}
            />
            <ChoiceSelect
              className="new-variable-select"
              aria-label="Unit"
              value={options.unit}
              options={[
                { value: 'days', label: 'days' },
                { value: 'weeks', label: 'weeks' },
                { value: 'months', label: 'months' },
                { value: 'years', label: 'years' },
              ]}
              onValueChange={value => patch({ unit: value as VariableOptions['unit'] })}
            />
            <span>and show in</span>
            <Input
              className="new-variable-zone"
              aria-label="Time zone"
              placeholder="Europe/London"
              value={options.timezone}
              onChange={event => patch({ timezone: event.target.value })}
            />
          </div>
        ) : null}

        {count ? (
          <div className="new-variable-preview" aria-live="polite">
            <strong>{count === 1 ? 'Adds 1 variable' : `Adds ${count} variables`}</strong>
            {labels.slice(0, 4).map(label => (
              <span key={label}>{label}</span>
            ))}
            {labels.length > 4 ? <span>and {labels.length - 4} more</span> : null}
          </div>
        ) : null}

        {(makesOneVariable(tool) || visiblePicked.length === 1) && count ? (
          <div className="merge-small-name">
            <span>Name</span>
            <Input
              className="merge-small-name-input"
              aria-label="New variable name"
              placeholder={labels[0]}
              value={options.name}
              onChange={event => patch({ name: event.target.value })}
            />
          </div>
        ) : null}

        <p className="merge-small-note">
          {busy
            ? 'Adding variables… this can take a few seconds for combine by pattern.'
            : problem && picked.length
              ? problem
              : 'Saves a new version. The original questions stay in the file.'}
        </p>
        {error ? <p className="merge-small-error">{error}</p> : null}

        <div className="merge-small-foot">
          <Button
            type="button"
            className="merge-small-secondary"
            disabled={busy}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            className="merge-small-primary"
            disabled={busy || Boolean(problem) || !datasetId}
            onClick={() => void add()}
          >
            {addLabel(count, busy)}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
