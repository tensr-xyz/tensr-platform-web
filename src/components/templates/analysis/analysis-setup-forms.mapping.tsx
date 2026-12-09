/** Setup forms for TEN-168 mapping extras (MCA, t-SNE, distance/scatter, save scores). */
'use client';

import * as React from 'react';

import type { AnalysisFormState } from '@/lib/analysis-definitions';
import {
  WIZARD_FIELD,
  type WizardFieldErrorsMap,
  type WizardFieldNoticesMap,
} from '@/lib/analysis-setup-validation';
import type { SchemaColumn } from '@/lib/analysis-report-types';
import {
  FormSectionLabel,
  MultiColumnPicker,
  NumericField,
} from '@/components/molecules/analysis-dialog';
import { Input } from '@/components/atoms/input';
import { Label } from '@/components/atoms/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/atoms/select';

type FormSliceProps = {
  form: AnalysisFormState;
  setForm: React.Dispatch<React.SetStateAction<AnalysisFormState>>;
  schema: SchemaColumn[];
  notices: WizardFieldNoticesMap;
  errors: WizardFieldErrorsMap;
};

function SaveScoresFields({ form, setForm }: Pick<FormSliceProps, 'form' | 'setForm'>) {
  return (
    <div className="flex flex-col gap-1.5" data-testid="save-scores">
      <FormSectionLabel>Save scores</FormSectionLabel>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={form.saveScores !== false}
          onChange={event => setForm(f => ({ ...f, saveScores: event.target.checked }))}
        />
        Save component / dimension scores as variables
      </label>
      {form.saveScores !== false ? (
        <Input
          placeholder="Variable name prefix (optional)"
          value={form.scoresName || ''}
          onChange={event => setForm(f => ({ ...f, scoresName: event.target.value }))}
        />
      ) : null}
      <p className="text-[10px] leading-snug text-muted-foreground">
        Adds one column per dimension on a copy of the file. People left out of the run stay blank.
        Open Responses to use the new variables.
      </p>
    </div>
  );
}

export function DistanceMatrixForm({ form, setForm, schema, errors }: FormSliceProps) {
  return (
    <section className="space-y-3" data-testid="distance-matrix-form">
      <FormSectionLabel>Variables</FormSectionLabel>
      <p className="text-[10px] leading-snug text-muted-foreground">
        Pick two or more numeric questions. The table is the distance between each pair of questions
        across respondents.
      </p>
      <MultiColumnPicker
        selected={form.selectedCols}
        onChange={selectedCols => setForm(f => ({ ...f, selectedCols }))}
        schema={schema}
        filterSlot="numeric"
        showTypeShortcuts
        minSelected={2}
        errors={errors[WIZARD_FIELD.columns]}
      />
      <div className="space-y-1.5">
        <Label>Metric</Label>
        <Select
          value={form.distanceMetric || 'euclidean'}
          onValueChange={value =>
            setForm(f => ({
              ...f,
              distanceMetric: value as AnalysisFormState['distanceMetric'],
            }))
          }
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="euclidean">Euclidean</SelectItem>
            <SelectItem value="manhattan">Manhattan</SelectItem>
            <SelectItem value="maximum">Maximum</SelectItem>
            <SelectItem value="correlation">1 − |correlation|</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </section>
  );
}

export function ScatterplotMatrixForm({ form, setForm, schema, errors }: FormSliceProps) {
  return (
    <section className="space-y-3" data-testid="scatterplot-matrix-form">
      <FormSectionLabel>Variables</FormSectionLabel>
      <p className="text-[10px] leading-snug text-muted-foreground">
        Every unique pair of the chosen numeric questions is plotted. Large files sample points so
        the charts stay readable; the reported n uses every complete row.
      </p>
      <MultiColumnPicker
        selected={form.selectedCols}
        onChange={selectedCols => setForm(f => ({ ...f, selectedCols }))}
        schema={schema}
        filterSlot="numeric"
        showTypeShortcuts
        minSelected={2}
        errors={errors[WIZARD_FIELD.columns]}
      />
    </section>
  );
}

export function McaForm({ form, setForm, schema, errors }: FormSliceProps) {
  return (
    <section className="space-y-3" data-testid="mca-form">
      <FormSectionLabel>Variables</FormSectionLabel>
      <p className="text-[10px] leading-snug text-muted-foreground">
        Two or more categorical questions. Categories are mapped with their value labels.
      </p>
      <MultiColumnPicker
        selected={form.selectedCols}
        onChange={selectedCols => setForm(f => ({ ...f, selectedCols }))}
        schema={schema}
        filterSlot="categorical"
        showTypeShortcuts
        minSelected={2}
        errors={errors[WIZARD_FIELD.columns]}
      />
      <NumericField
        label="Dimensions (optional)"
        value={form.pcaNComponents}
        onChange={pcaNComponents => setForm(f => ({ ...f, pcaNComponents }))}
        hint="Leave blank for two dimensions."
      />
      <SaveScoresFields form={form} setForm={setForm} />
    </section>
  );
}

export function TsneForm({ form, setForm, schema, errors }: FormSliceProps) {
  return (
    <section className="space-y-3" data-testid="tsne-form">
      <FormSectionLabel>Variables</FormSectionLabel>
      <p className="text-[10px] leading-snug text-muted-foreground">
        Two or more numeric questions. The map shows each person in two dimensions.
      </p>
      <MultiColumnPicker
        selected={form.selectedCols}
        onChange={selectedCols => setForm(f => ({ ...f, selectedCols }))}
        schema={schema}
        filterSlot="numeric"
        showTypeShortcuts
        minSelected={2}
        errors={errors[WIZARD_FIELD.columns]}
      />
      <NumericField
        label="Perplexity"
        value={form.tsnePerplexity || '30'}
        onChange={tsnePerplexity => setForm(f => ({ ...f, tsnePerplexity }))}
        hint="Typical values are 5–50. Lower keeps local neighbourhoods tighter."
      />
      <SaveScoresFields form={form} setForm={setForm} />
    </section>
  );
}

export function PcaSaveScoresAddon({ form, setForm }: Pick<FormSliceProps, 'form' | 'setForm'>) {
  return <SaveScoresFields form={form} setForm={setForm} />;
}
