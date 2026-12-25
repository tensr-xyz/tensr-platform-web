'use client';

import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { ChoiceSelect } from '@/components/ui/select';
import {
  MCC_OPTIONS,
  MEANS_POST_HOC_OPTIONS,
  type TableSignificanceSettings,
} from '@/lib/table-significance';

/** Right-hand significance options for the Tables screen (Paper 9b). */
export function TableSignificancePanel({
  settings,
  onChange,
  onClose,
  controlOptions,
  columnOptions = [],
}: {
  settings: TableSignificanceSettings;
  onChange: (next: TableSignificanceSettings) => void;
  /** Escape dismisses the panel (retest finding on TEN-165). */
  onClose?: () => void;
  controlOptions: { value: string; label: string }[];
  columnOptions?: { value: string; label: string }[];
}) {
  const set = (patch: Partial<TableSignificanceSettings>) => onChange({ ...settings, ...patch });
  const dunnett = settings.meansPostHoc === 'dunnett';
  const pairs = settings.comparePairs.length
    ? settings.comparePairs
    : [['', ''] as [string, string]];
  const setPair = (index: number, side: 0 | 1, value: string) => {
    const next = pairs.map(pair => [...pair] as [string, string]);
    next[index][side] = value;
    set({ comparePairs: next.filter(pair => pair[0] && pair[1]) });
  };

  useEffect(() => {
    if (!onClose) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <aside className="tables-sig-panel" aria-label="Significance">
      <h3 className="tables-sig-title">Significance</h3>

      <div className="tables-sig-field">
        <span className="tables-sig-label">Show as</span>
        <div className="tables-sig-pills" role="group" aria-label="Show as">
          {(
            [
              ['letters', 'Letters'],
              ['arrows', 'Arrows vs total'],
              ['off', 'Off'],
            ] as const
          ).map(([value, label]) => (
            <Button
              key={value}
              type="button"
              className="tables-sig-pill"
              data-active={settings.showAs === value}
              aria-pressed={settings.showAs === value}
              onClick={() => set({ showAs: value })}
            >
              {label}
            </Button>
          ))}
        </div>
      </div>

      <div className="tables-sig-field">
        <span className="tables-sig-label">Confidence</span>
        <div className="tables-sig-pills" role="group" aria-label="Confidence">
          {([90, 95, 99] as const).map(value => (
            <Button
              key={value}
              type="button"
              className="tables-sig-pill"
              data-active={settings.confidence === value}
              aria-pressed={settings.confidence === value}
              onClick={() => set({ confidence: value })}
            >
              {value}%
            </Button>
          ))}
        </div>
      </div>

      <div className="tables-sig-field">
        <span className="tables-sig-label">Many columns at once</span>
        <ChoiceSelect
          className="tables-sig-select"
          aria-label="Many columns at once"
          value={settings.multipleComparison}
          onValueChange={value =>
            set({
              multipleComparison: value as TableSignificanceSettings['multipleComparison'],
            })
          }
          options={MCC_OPTIONS}
        />
        <span className="tables-sig-hint">None · Bonferroni · False discovery rate</span>
      </div>

      <div className="tables-sig-field">
        <span className="tables-sig-label">Comparing means</span>
        <ChoiceSelect
          className="tables-sig-select"
          aria-label="Comparing means"
          value={settings.meansPostHoc}
          onValueChange={value =>
            set({ meansPostHoc: value as TableSignificanceSettings['meansPostHoc'] })
          }
          options={MEANS_POST_HOC_OPTIONS}
        />
        <span className="tables-sig-hint">
          Tukey · Fisher LSD · Dunnett (vs a control) · Duncan · SNK
        </span>
      </div>

      <div className="tables-sig-field">
        <span className="tables-sig-label">Control group (Dunnett only)</span>
        <ChoiceSelect
          className="tables-sig-select"
          aria-label="Control group"
          value={dunnett ? settings.dunnettControl : ''}
          disabled={!dunnett}
          placeholder="Pick a column"
          onValueChange={value => set({ dunnettControl: value })}
          options={[{ value: '', label: 'Pick a column' }, ...controlOptions]}
        />
      </div>

      <div className="tables-sig-field">
        <span className="tables-sig-label">Tails</span>
        <ChoiceSelect
          className="tables-sig-select"
          aria-label="Tails"
          value={settings.tail}
          onValueChange={value => set({ tail: value as TableSignificanceSettings['tail'] })}
          options={[
            { value: 'two_tailed', label: 'Two-tailed' },
            { value: 'one_tailed', label: 'One-tailed' },
          ]}
        />
      </div>

      <label className="tables-sig-default">
        <Checkbox
          checked={settings.rowComparisons}
          onCheckedChange={checked => set({ rowComparisons: checked === true })}
        />
        <span>Compare rows inside each column</span>
      </label>

      <label className="tables-sig-default">
        <Checkbox
          checked={settings.includeNet}
          onCheckedChange={checked => set({ includeNet: checked === true })}
        />
        <span>Include the NET column</span>
      </label>

      <label className="tables-sig-default">
        <Checkbox
          checked={settings.cellVsRest}
          onCheckedChange={checked => set({ cellVsRest: checked === true })}
        />
        <span>Test each cell against the rest</span>
      </label>

      <label className="tables-sig-default">
        <Checkbox
          checked={settings.combinedPValues}
          onCheckedChange={checked => set({ combinedPValues: checked === true })}
        />
        <span>Combined p-values</span>
      </label>

      {columnOptions.length >= 2 ? (
        <div className="tables-sig-field">
          <span className="tables-sig-label">Planned pairs</span>
          {pairs.map((pair, index) => (
            <div key={`pair-${index}`} className="tables-sig-pair">
              <ChoiceSelect
                className="tables-sig-select"
                aria-label={`Planned pair ${index + 1} left`}
                value={pair[0] || ''}
                placeholder="First column"
                onValueChange={value => setPair(index, 0, value)}
                options={columnOptions}
              />
              <ChoiceSelect
                className="tables-sig-select"
                aria-label={`Planned pair ${index + 1} right`}
                value={pair[1] || ''}
                placeholder="Second column"
                onValueChange={value => setPair(index, 1, value)}
                options={columnOptions}
              />
            </div>
          ))}
          <Button
            type="button"
            className="tables-sig-pill"
            onClick={() => set({ comparePairs: [...settings.comparePairs, ['', '']] })}
          >
            Add pair
          </Button>
          <span className="tables-sig-hint">
            Only these pairs are tested and corrected. Clear them to test every pair.
          </span>
        </div>
      ) : null}

      <div className="tables-sig-field">
        <span className="tables-sig-label">Finite population</span>
        <Input
          aria-label="Finite population"
          value={settings.finitePopulation}
          onChange={event => set({ finitePopulation: event.target.value })}
        />
      </div>

      <div className="tables-sig-field">
        <span className="tables-sig-label">Variance and SD</span>
        <ChoiceSelect
          className="tables-sig-select"
          aria-label="Variance and SD"
          value={settings.varianceFormula}
          onValueChange={value =>
            set({ varianceFormula: value as TableSignificanceSettings['varianceFormula'] })
          }
          options={[
            { value: 'sample', label: 'Sample' },
            { value: 'population', label: 'Population' },
          ]}
        />
      </div>

      <div className="tables-sig-field">
        <span className="tables-sig-label">Minimum base for testing</span>
        <Input
          aria-label="Minimum base for testing"
          value={settings.minTestBase}
          onChange={event => set({ minTestBase: event.target.value })}
        />
      </div>

      <label className="tables-sig-default">
        <Checkbox
          checked={settings.besselMeans}
          onCheckedChange={checked => set({ besselMeans: checked === true })}
        />
        <span>Bessel correction</span>
      </label>

      <div className="tables-sig-field">
        <span className="tables-sig-label">Equal-variance base</span>
        <Input
          aria-label="Equal-variance base"
          value={settings.equalVarianceBase}
          onChange={event => set({ equalVarianceBase: event.target.value })}
        />
      </div>

      <label className="tables-sig-default">
        <Checkbox
          checked={settings.twoLetterLevels}
          onCheckedChange={checked => set({ twoLetterLevels: checked === true })}
        />
        <span>Two levels, lower and upper case</span>
      </label>

      <div className="tables-sig-field">
        <span className="tables-sig-label">Untested cell symbol</span>
        <Input
          aria-label="Untested cell symbol"
          value={settings.untestedSymbol}
          onChange={event => set({ untestedSymbol: event.target.value })}
        />
      </div>

      <div className="tables-sig-field">
        <span className="tables-sig-label">Weights in tests</span>
        <ChoiceSelect
          className="tables-sig-select"
          aria-label="Weights in tests"
          value={settings.weightMethod}
          onValueChange={value =>
            set({ weightMethod: value as TableSignificanceSettings['weightMethod'] })
          }
          options={[
            { value: 'q_taylor_srs', label: 'Taylor series' },
            { value: 'q_kish_ess', label: 'Kish' },
            { value: 'typed_deff', label: 'Typed design effect' },
            { value: 'q_unweighted_n', label: 'Unweighted bases' },
          ]}
        />
      </div>

      {settings.weightMethod === 'typed_deff' ? (
        <div className="tables-sig-field">
          <span className="tables-sig-label">Design effect</span>
          <Input
            aria-label="Design effect"
            value={settings.typedDesignEffect}
            onChange={event => set({ typedDesignEffect: event.target.value })}
          />
        </div>
      ) : null}

      <div className="tables-sig-field">
        <span className="tables-sig-label">Preset</span>
        <ChoiceSelect
          className="tables-sig-select"
          aria-label="Testing preset"
          value={settings.testingPreset}
          onValueChange={value =>
            set({ testingPreset: value as TableSignificanceSettings['testingPreset'] })
          }
          options={[
            { value: '', label: 'None' },
            { value: 'spss', label: 'SPSS' },
            { value: 'quantum', label: 'Quantum' },
            { value: 'survey_reporter', label: 'Survey Reporter' },
          ]}
        />
      </div>

      <label className="tables-sig-default">
        <Checkbox
          checked={settings.asProjectDefault}
          onCheckedChange={checked => set({ asProjectDefault: checked === true })}
        />
        <span>Make this the project default</span>
      </label>
    </aside>
  );
}
