'use client';

import * as React from 'react';
import { Checkbox } from '@/components/atoms/checkbox';
import { Input } from '@/components/atoms/input';
import { Label } from '@/components/atoms/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/atoms/select';
import {
  AdvancedOptionsDisclosure,
  ColumnSelect,
  FormSectionLabel,
  MultiColumnPicker,
} from '@/components/molecules/analysis-dialog';
import type { ColumnSlotType } from '@/lib/analysis-column-types';
import type { DatasetPreview, SchemaColumn } from '@/lib/analysis-report-types';
import {
  advancedChanged,
  defaultsLine,
  fieldChanged,
  isWeightParam,
  namesForParam,
  paramLabel,
  valuesFromSpec,
  type AnalysisSpec,
  type SpecParam,
} from '@/lib/analysis-spec-setup';
import { factorModelSpec } from '@/lib/factor-model-spec';

const FACTOR_DEFAULT_KEYS = new Set([
  'efa',
  'confirmatory_factor_analysis',
  'structural_equation_modelling',
  'correspondence',
  'multidimensional_scaling',
  'mca',
]);

type Props = {
  spec: AnalysisSpec;
  values: Record<string, unknown>;
  onChange: (name: string, value: unknown) => void;
  schema: SchemaColumn[];
  preview?: DatasetPreview | null;
  /** Descriptives waits to show the empty-variable error until Run or a change. */
  revealSelectionError?: boolean;
  /** Active survey weight. A fresh dialog prefill of this column is not a change. */
  activeWeight?: string | null;
  /** A re-run keeps the spec defaults as the Changed baseline. */
  storedBody?: boolean;
};

function asText(value: unknown): string {
  if (value == null) return '';
  return String(value);
}

const RESIDUAL_PLOT_LABELS: Record<string, string> = {
  none: 'None',
  residuals_fitted: 'Residuals vs fitted',
  qq: 'Q-Q plot',
  both: 'Both',
  all: 'All eight diagnostic plots',
};

const ENUM_LABELS: Record<string, string> = {
  enter: 'Enter',
  forward: 'Forward',
  backward: 'Backward',
  stepwise: 'Stepwise',
  listwise: 'Exclude listwise',
  pairwise: 'Exclude pairwise',
  multiple_imputation: 'Multiple imputation',
  dummy_adjustment: 'Dummy-variable adjustment',
  gaussian: 'Gaussian',
  binomial: 'Binomial',
  poisson: 'Poisson',
  quasipoisson: 'Quasi-Poisson',
  gamma: 'Gamma',
  multinomial: 'Multinomial logit',
  none: 'None',
  HC0: 'HC0',
  HC1: 'HC1',
  HC2: 'HC2',
  HC3: 'HC3',
  linear_regression: 'Linear regression (OLS)',
  random_forest_regression: 'Random forest',
  gradient_boosting: 'Gradient boosting',
};

const SAVE_KIND_LABELS: Record<string, string> = {
  fitted: 'Fitted values',
  predicted: 'Predicted values',
  residuals: 'Residuals',
  probability: 'Class probabilities',
  predicted_class: 'Predicted class',
  discriminant: 'Discriminant scores',
  propensity_weight: 'Propensity weight',
};

const COMPARE_MODEL_IDS = [
  'linear_regression',
  'random_forest_regression',
  'gradient_boosting',
] as const;

function saveKindsFor(analysisKey: string | undefined): string[] {
  if (analysisKey === 'linear_regression') return ['fitted', 'predicted', 'residuals'];
  if (analysisKey === 'logistic_regression') return ['probability', 'predicted_class', 'residuals'];
  if (analysisKey === 'multinomial_logit') return ['probability', 'predicted_class'];
  if (analysisKey === 'random_forest_regression') return ['predicted', 'residuals'];
  if (analysisKey === 'random_forest_classification' || analysisKey === 'svm_classification') {
    return ['probability', 'predicted_class'];
  }
  if (analysisKey === 'discriminant_analysis') return ['discriminant'];
  if (analysisKey === 'propensity_weights') return ['propensity_weight'];
  return ['fitted', 'predicted', 'residuals', 'probability', 'predicted_class'];
}

/** Plain words for a spec enum. The stored value stays the route id. */
export function specEnumLabel(paramName: string, value: string): string {
  if (paramName === 'residual_plots' && RESIDUAL_PLOT_LABELS[value]) {
    return RESIDUAL_PLOT_LABELS[value];
  }
  if (ENUM_LABELS[value]) return ENUM_LABELS[value];
  if (!value.includes('_')) return value;
  const words = value.replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function asColumns(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string');
}

function slotOf(param: SpecParam): ColumnSlotType | undefined {
  const types = (param.columnTypes ?? []).filter(type => type && type !== 'any');
  const slot = types[0];
  if (slot === 'numeric' || slot === 'categorical' || slot === 'date/time' || slot === 'string') {
    return slot;
  }
  return undefined;
}

function ChangedDot({ show }: { show: boolean }) {
  if (!show) return null;
  return <span className="inline-block size-1.5 rounded-full bg-primary" aria-label="Changed" />;
}

function FieldLabel({
  param,
  changed,
  htmlFor,
}: {
  param: SpecParam;
  changed: boolean;
  htmlFor: string;
}) {
  return (
    <Label
      htmlFor={htmlFor}
      className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"
    >
      {paramLabel(param)}
      <ChangedDot show={changed} />
    </Label>
  );
}

function ParamField({
  param,
  value,
  onChange,
  schema,
  preview,
  revealSelectionError,
  analysisKey,
  seeded,
}: {
  analysisKey?: string;
  param: SpecParam;
  value: unknown;
  onChange: (value: unknown) => void;
  schema: SchemaColumn[];
  preview?: DatasetPreview | null;
  revealSelectionError?: boolean;
  seeded?: unknown;
}) {
  const changed = fieldChanged(param, value, seeded);
  const label = paramLabel(param);
  const fieldId = `spec-${param.name}`;

  if (param.type === 'column' || isWeightParam(param)) {
    return (
      <div className="flex flex-col gap-1.5">
        <FieldLabel param={param} changed={changed} htmlFor={fieldId} />
        <ColumnSelect
          id={fieldId}
          label=""
          value={asText(value)}
          onChange={onChange}
          schema={schema}
          names={namesForParam(schema, param, preview, analysisKey)}
          expectedType={slotOf(param)}
          allowEmpty={param.role !== 'required' || isWeightParam(param)}
          emptyLabel="None"
        />
      </div>
    );
  }

  if (param.name === 'save_variables') {
    const selected = asColumns(value);
    return (
      <div className="flex flex-col gap-1.5">
        <FieldLabel param={param} changed={changed} htmlFor={fieldId} />
        <div className="flex flex-col gap-1.5">
          {saveKindsFor(analysisKey).map(kind => {
            const id = `${fieldId}-${kind}`;
            const checked = selected.includes(kind);
            return (
              <div key={kind} className="flex items-center gap-2">
                <Checkbox
                  id={id}
                  checked={checked}
                  onCheckedChange={next => {
                    const on = next === true;
                    onChange(
                      on
                        ? [...selected.filter(item => item !== kind), kind]
                        : selected.filter(item => item !== kind)
                    );
                  }}
                />
                <Label htmlFor={id} className="text-sm font-normal">
                  {SAVE_KIND_LABELS[kind] || kind}
                </Label>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (param.name === 'models') {
    const selected = asColumns(value);
    return (
      <div className="flex flex-col gap-1.5">
        <FieldLabel param={param} changed={changed} htmlFor={fieldId} />
        <div className="flex flex-col gap-1.5">
          {COMPARE_MODEL_IDS.map(modelId => {
            const id = `${fieldId}-${modelId}`;
            const checked = selected.includes(modelId);
            return (
              <div key={modelId} className="flex items-center gap-2">
                <Checkbox
                  id={id}
                  checked={checked}
                  onCheckedChange={next => {
                    const on = next === true;
                    onChange(
                      on
                        ? [...selected.filter(item => item !== modelId), modelId]
                        : selected.filter(item => item !== modelId)
                    );
                  }}
                />
                <Label htmlFor={id} className="text-sm font-normal">
                  {specEnumLabel('models', modelId)}
                </Label>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  const columnList =
    param.type === 'columns' &&
    ((param.columnTypes ?? []).some(type => type === 'numeric' || type === 'categorical') ||
      /column|predictor|independent|exog|covariate|indicator|feature|set_/.test(param.name));
  if (columnList) {
    return (
      <div className="flex flex-col gap-1.5">
        <FieldLabel param={param} changed={changed} htmlFor={fieldId} />
        <MultiColumnPicker
          id={fieldId}
          selected={asColumns(value)}
          onChange={onChange}
          schema={schema.filter(column =>
            namesForParam(schema, param, preview, analysisKey).includes(column.name)
          )}
          filterSlot={slotOf(param)}
          minSelected={param.role === 'required' ? 1 : undefined}
          selectionNoun={/variable/i.test(paramLabel(param)) ? 'variable' : 'column'}
          revealSelectionError={revealSelectionError}
          showEmptyIncludesAll={param.role !== 'required'}
        />
      </div>
    );
  }

  if (param.type === 'columns') {
    const items = Array.isArray(value) ? value.map(item => String(item)) : [];
    return (
      <div className="flex flex-col gap-1.5">
        <FieldLabel param={param} changed={changed} htmlFor={fieldId} />
        <Input
          id={fieldId}
          value={items.join(', ')}
          onChange={event =>
            onChange(
              event.target.value
                .split(',')
                .map(part => part.trim())
                .filter(Boolean)
            )
          }
          className="h-8 text-sm"
          placeholder={param.displayDefault || 'None'}
        />
      </div>
    );
  }

  if (param.type === 'boolean') {
    const id = `spec-${param.name}`;
    return (
      <div className="flex items-center gap-2">
        <Checkbox
          id={id}
          checked={value === true}
          onCheckedChange={checked => onChange(checked === true)}
        />
        <Label htmlFor={id} className="inline-flex items-center gap-1.5 text-sm font-normal">
          {label}
          <ChangedDot show={changed} />
        </Label>
      </div>
    );
  }

  if (param.type === 'enum') {
    return (
      <div className="flex flex-col gap-1.5">
        <FieldLabel param={param} changed={changed} htmlFor={fieldId} />
        <Select value={asText(value)} onValueChange={onChange}>
          <SelectTrigger id={fieldId} className="h-9 w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="z-[250]">
            {(param.enum ?? []).map(option => (
              <SelectItem key={option} value={option}>
                {specEnumLabel(param.name, option)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    );
  }

  if (param.type === 'integer' || param.type === 'number') {
    return (
      <div className="flex flex-col gap-1.5">
        <FieldLabel param={param} changed={changed} htmlFor={fieldId} />
        <Input
          id={fieldId}
          type="number"
          inputSize="sm"
          className="h-8 w-28"
          step={param.type === 'integer' ? 1 : 'any'}
          value={value == null || value === '' ? '' : String(value)}
          onChange={event => {
            const next = event.target.value;
            if (next === '') {
              onChange(param.default ?? '');
              return;
            }
            const parsed = param.type === 'integer' ? Number.parseInt(next, 10) : Number(next);
            if (Number.isFinite(parsed)) onChange(parsed);
          }}
        />
      </div>
    );
  }

  const jsonList =
    param.type === 'json' &&
    (Array.isArray(param.default) || Array.isArray(value)) &&
    (Array.isArray(value) ? value.every(item => typeof item === 'number') : true);
  if (jsonList) {
    return (
      <div className="flex flex-col gap-1.5">
        <FieldLabel param={param} changed={changed} htmlFor={fieldId} />
        <Input
          id={fieldId}
          value={Array.isArray(value) ? value.join(', ') : ''}
          onChange={event => {
            const parts = event.target.value
              .split(',')
              .map(part => part.trim())
              .filter(Boolean)
              .map(part => Number(part));
            onChange(parts.every(part => Number.isFinite(part)) ? parts : value);
          }}
          className="h-8 font-mono text-xs"
          placeholder="1, 0, 0"
        />
      </div>
    );
  }

  if (param.type === 'json') {
    return (
      <div className="flex flex-col gap-1.5">
        <FieldLabel param={param} changed={changed} htmlFor={fieldId} />
        <textarea
          id={fieldId}
          className="min-h-16 w-full rounded-md border border-border bg-background px-2 py-1.5 font-mono text-xs"
          value={value == null || value === '' ? '' : JSON.stringify(value)}
          onChange={event => {
            const text = event.target.value.trim();
            if (!text) {
              onChange(null);
              return;
            }
            try {
              onChange(JSON.parse(text));
            } catch {
              onChange(value);
            }
          }}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1.5">
      <FieldLabel param={param} changed={changed} htmlFor={fieldId} />
      <Input
        id={fieldId}
        value={asText(value)}
        onChange={event => onChange(event.target.value)}
        className="h-8 text-sm"
        placeholder="None"
      />
    </div>
  );
}

export function SpecDrivenSetup({
  spec,
  values,
  onChange,
  schema,
  preview,
  revealSelectionError,
  activeWeight = null,
  storedBody = false,
}: Props) {
  const required = spec.params.filter(param => param.role === 'required' && !param.report);
  const defaults = spec.params.filter(param => param.role === 'default' && !param.report);
  const advanced = spec.params.filter(param => param.role === 'advanced' && !param.report);
  const seeded = storedBody ? undefined : valuesFromSpec(spec, null, activeWeight, schema, preview);

  const generatedSpec = React.useRef('');
  React.useEffect(() => {
    if (
      spec.key !== 'confirmatory_factor_analysis' &&
      spec.key !== 'structural_equation_modelling'
    ) {
      return;
    }
    const columns = asColumns(
      spec.key === 'confirmatory_factor_analysis' ? values.indicators : values.columns
    );
    const current = typeof values.model_spec === 'string' ? values.model_spec : '';
    if (current.trim() && current !== generatedSpec.current) return;
    const next = factorModelSpec(columns);
    generatedSpec.current = next;
    if (next && next !== current) onChange('model_spec', next);
    // The parent setter is recreated each render. The selection is the input.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spec.key, values.indicators, values.columns, values.model_spec]);

  return (
    <div className="space-y-4">
      {required.length ? (
        <div className="space-y-3">
          <FormSectionLabel>Required</FormSectionLabel>
          {required.map(param => (
            <ParamField
              key={param.name}
              analysisKey={spec.key}
              param={param}
              value={values[param.name]}
              onChange={value => onChange(param.name, value)}
              schema={schema}
              preview={preview}
              revealSelectionError={spec.key === 'descriptives' ? revealSelectionError : undefined}
              seeded={seeded?.[param.name]}
            />
          ))}
        </div>
      ) : null}
      {defaults.length || advanced.length || spec.key in FACTOR_DEFAULT_KEYS ? (
        <p className="rounded-md bg-muted/60 px-2.5 py-1.5 text-[11px] leading-snug text-muted-foreground">
          <span className="font-medium text-foreground">Defaults. </span>
          {defaultsLine(spec, values)}
        </p>
      ) : null}
      {defaults.length || advanced.length ? (
        <AdvancedOptionsDisclosure changed={advancedChanged(spec, values, seeded)}>
          {defaults.map(param => (
            <ParamField
              key={param.name}
              analysisKey={spec.key}
              param={param}
              value={values[param.name]}
              onChange={value => onChange(param.name, value)}
              schema={schema}
              preview={preview}
              seeded={seeded?.[param.name]}
            />
          ))}
          {advanced.map(param => (
            <ParamField
              key={param.name}
              analysisKey={spec.key}
              param={param}
              value={values[param.name]}
              onChange={value => onChange(param.name, value)}
              schema={schema}
              preview={preview}
              seeded={seeded?.[param.name]}
            />
          ))}
        </AdvancedOptionsDisclosure>
      ) : null}
    </div>
  );
}
