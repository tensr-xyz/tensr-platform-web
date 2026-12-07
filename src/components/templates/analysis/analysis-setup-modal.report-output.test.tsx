/**
 * TEN-251: Report output Style / Decimal places must open above the setup dialog.
 * Factor/Dependent already use ColumnSelect at z-[250]; ChoiceSelect used to stay at z-50.
 */
import React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';

import { AnalysisSetupModal } from './analysis-setup-modal';

jest.mock('@/lib/analysis-spec-setup', () => ({
  analysisSpecsLoaded: () => true,
  ensureAnalysisSpecs: async () => undefined,
  specFor: () => undefined,
  isWeightParam: () => false,
  bodyFromSpec: () => ({}),
  valuesFromSpec: () => ({}),
  specRunBlockers: () => [],
}));

jest.mock('@/lib/api-client', () => ({
  apiClient: {
    datasets: {
      getMetadata: jest.fn().mockResolvedValue({}),
    },
  },
}));

function layerFromClass(el: Element): number {
  const className = typeof el.className === 'string' ? el.className : String(el.className);
  const bracket = className.match(/(?:^|\s)z-\[(\d+)\](?:\s|$)/);
  if (bracket) return Number(bracket[1]);
  const plain = className.match(/(?:^|\s)z-(\d+)(?:\s|$)/);
  return plain ? Number(plain[1]) : 0;
}

const schema = [
  { name: 'age_group', type: 'categorical', label: 'Age group' },
  { name: 'spend', type: 'numeric', label: 'Monthly spend' },
];

function renderSetup() {
  return render(
    <AnalysisSetupModal
      open
      onOpenChange={() => undefined}
      initialOp="anova_oneway"
      schema={schema as never}
      datasetId="ds-1"
      busy={false}
      onRun={async () => undefined}
      onBackToPalette={() => undefined}
    />
  );
}

describe('Report output selects open above the dialog (TEN-251)', () => {
  beforeAll(() => {
    // Radix Select needs these; jsdom does not provide them.
    Element.prototype.hasPointerCapture = () => false;
    Element.prototype.setPointerCapture = () => undefined;
    Element.prototype.releasePointerCapture = () => undefined;
    Element.prototype.scrollIntoView = () => undefined;
  });

  it.each([
    ['Output style', 'SPSS-style table'],
    ['Output style', 'Harvard'],
    ['Decimal places', '3'],
  ])('%s list layer is above the dialog (option %s)', async (ariaLabel, optionLabel) => {
    renderSetup();

    const dialog = await screen.findByRole('dialog');
    expect(layerFromClass(dialog)).toBeGreaterThanOrEqual(200);

    const trigger = screen.getByRole('combobox', { name: ariaLabel });
    await act(async () => {
      fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false, pointerType: 'mouse' });
      fireEvent.click(trigger);
    });

    const list = await screen.findByRole('listbox');
    expect(layerFromClass(list)).toBeGreaterThan(layerFromClass(dialog));
    expect(within(list).getByRole('option', { name: optionLabel })).toBeTruthy();
  });

  it('picking SPSS-style raises the Decimal places style-default option to 3', async () => {
    renderSetup();
    expect(screen.getByRole('combobox', { name: 'Decimal places' })).toHaveTextContent(
      'APA 7 default (2)'
    );

    const style = screen.getByRole('combobox', { name: 'Output style' });
    await act(async () => {
      fireEvent.pointerDown(style, { button: 0, ctrlKey: false, pointerType: 'mouse' });
      fireEvent.click(style);
    });
    await act(async () => {
      fireEvent.click(await screen.findByRole('option', { name: 'SPSS-style table' }));
    });

    expect(screen.getByRole('combobox', { name: 'Decimal places' })).toHaveTextContent(
      'SPSS-style table default (3)'
    );
  });
});
