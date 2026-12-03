import { fireEvent, render, screen } from '@testing-library/react';

import { ChoiceModellingDialog } from './index';

jest.mock('@/lib/api-client', () => ({
  apiClient: {
    datasets: { analyze: { run: jest.fn() } },
  },
}));

jest.mock('@/lib/open-analysis-result-tab', () => ({
  openAnalysisResultTab: jest.fn(),
}));

describe('choice modelling dialog', () => {
  it('explains MaxDiff from the best, worst, and set columns', () => {
    render(
      <ChoiceModellingDialog mode="maxdiff">
        <button type="button">Open MaxDiff</button>
      </ChoiceModellingDialog>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Open MaxDiff' }));
    expect(screen.getByText(/Item codes are read from those columns/)).toBeInTheDocument();
    expect(screen.queryByText(/Long choice data/)).not.toBeInTheDocument();
  });

  it.each(['maxdiff', 'cbc'] as const)(
    'keeps save as variables out of the %s dialog until individual utilities are chosen',
    mode => {
      render(
        <ChoiceModellingDialog mode={mode}>
          <button type="button">Open</button>
        </ChoiceModellingDialog>
      );
      fireEvent.click(screen.getByRole('button', { name: 'Open' }));
      expect(screen.queryByTestId('save-choice-variables')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Save variables' })).not.toBeInTheDocument();
    }
  );
});
