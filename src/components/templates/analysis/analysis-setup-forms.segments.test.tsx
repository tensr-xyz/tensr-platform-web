import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { ClusterForm, DbscanForm, LcaForm, PcaForm } from './analysis-setup-forms';
import {
  buildBodyFromForm,
  defaultFormFieldsFromSchema,
  formStateFromBody,
  membershipPayload,
  mapDimensionsPayload,
  type AnalysisFormState,
  type AnalysisKey,
} from '@/lib/analysis-definitions';
import type { SchemaColumn } from '@/lib/analysis-report-types';

const SCHEMA: SchemaColumn[] = ['a', 'b', 'c', 'd'].map(name => ({
  name,
  type: 'numeric',
  missing_count: 0,
}));

function formFor(analysis: AnalysisKey, overrides: Partial<AnalysisFormState> = {}) {
  return {
    analysis,
    ...defaultFormFieldsFromSchema(SCHEMA),
    selectedCols: ['a', 'b', 'c'],
    ...overrides,
  } as AnalysisFormState;
}

function Harness({
  analysis,
  Form,
  start,
  onChange,
}: {
  analysis: AnalysisKey;
  Form: typeof ClusterForm;
  start?: Partial<AnalysisFormState>;
  onChange: (form: AnalysisFormState) => void;
}) {
  const [form, setForm] = React.useState(formFor(analysis, start));
  React.useEffect(() => {
    onChange(form);
  }, [form, onChange]);
  return (
    <Form
      form={form}
      setForm={setForm}
      schema={SCHEMA}
      allNames={SCHEMA.map(column => column.name)}
      notices={{}}
      errors={{}}
    />
  );
}

describe('TEN-95: save segment membership as a variable', () => {
  const segmentations: { analysis: AnalysisKey; Form: typeof ClusterForm }[] = [
    { analysis: 'cluster_analysis', Form: ClusterForm },
    { analysis: 'dbscan', Form: DbscanForm },
    { analysis: 'latent_class_analysis', Form: LcaForm },
  ];

  it.each(segmentations)('$analysis saves membership unless told not to', ({ analysis }) => {
    const body = buildBodyFromForm(formFor(analysis));
    expect(body).not.toHaveProperty('save_membership');
    expect(body).not.toHaveProperty('membership_name');
    expect(buildBodyFromForm(formFor(analysis, { saveMembership: false }))).toMatchObject({
      save_membership: false,
    });
    expect(
      buildBodyFromForm(formFor(analysis, { membershipName: '  Value   segments (3) ' }))
    ).toMatchObject({ membership_name: 'Value segments (3)' });
  });

  it.each([
    ['blank', '', {}],
    ['spaces only', '   ', {}],
    ['a name', 'Shopper types', { membership_name: 'Shopper types' }],
    ['a very long name', 'x'.repeat(200), { membership_name: 'x'.repeat(80) }],
  ])('names the variable from %s', (_label, typed, expected) => {
    expect(membershipPayload({ saveMembership: true, membershipName: typed })).toEqual(expected);
  });

  it('does not send a name when saving is switched off', () => {
    expect(membershipPayload({ saveMembership: false, membershipName: 'Ignored' })).toEqual({
      save_membership: false,
    });
  });

  it.each(segmentations)('$analysis form restores the choice when re-run', ({ analysis }) => {
    const restored = formStateFromBody(
      analysis,
      { save_membership: false, membership_name: 'Types' },
      SCHEMA
    );
    expect(restored.saveMembership).toBe(false);
    expect(restored.membershipName).toBe('Types');
    expect(formStateFromBody(analysis, {}, SCHEMA).saveMembership).toBe(true);
  });

  it.each(segmentations)(
    '$analysis form shows a Save as variables box that hides the name when switched off',
    ({ analysis, Form }) => {
      const seen: AnalysisFormState[] = [];
      render(<Harness analysis={analysis} Form={Form} onChange={f => seen.push(f)} />);
      const box = screen.getByRole('checkbox', { name: /segment membership/i });
      expect(box).toBeChecked();
      fireEvent.change(screen.getByLabelText(/variable name/i), {
        target: { value: 'Shopper types' },
      });
      expect(seen.at(-1)?.membershipName).toBe('Shopper types');
      fireEvent.click(box);
      expect(seen.at(-1)?.saveMembership).toBe(false);
      expect(screen.queryByLabelText(/variable name/i)).not.toBeInTheDocument();
    }
  );
});

describe('TEN-95: choose the two dimensions a map shows', () => {
  it.each([
    ['blank', '', '', {}],
    ['both set', '1', '3', { plot_x: 1, plot_y: 3 }],
    ['only across', '2', '', { plot_x: 2 }],
    ['not a whole number', '1.5', 'two', {}],
    ['zero or negative', '0', '-1', {}],
    ['padded', ' 4 ', ' 2 ', { plot_x: 4, plot_y: 2 }],
  ])('sends only usable choices (%s)', (_label, across, up, expected) => {
    expect(mapDimensionsPayload({ mapAcross: across, mapUp: up })).toEqual(expected);
  });

  it.each(['pca', 'multidimensional_scaling'] as AnalysisKey[])(
    '%s sends the chosen dimensions and restores them on re-run',
    analysis => {
      const body = buildBodyFromForm(formFor(analysis, { mapAcross: '2', mapUp: '3' }));
      expect(body).toMatchObject({ plot_x: 2, plot_y: 3 });
      const restored = formStateFromBody(analysis, body, SCHEMA);
      expect([restored.mapAcross, restored.mapUp]).toEqual(['2', '3']);
      expect(buildBodyFromForm(formFor(analysis))).not.toHaveProperty('plot_x');
    }
  );

  it.each([
    ['pca', /Across \(component number\)/],
    ['multidimensional_scaling', /Across \(dimension number\)/],
  ] as [AnalysisKey, RegExp][])('%s form words the choice for its own axes', (analysis, label) => {
    render(<Harness analysis={analysis} Form={PcaForm} onChange={() => undefined} />);
    expect(screen.getByText(label)).toBeInTheDocument();
  });
});
