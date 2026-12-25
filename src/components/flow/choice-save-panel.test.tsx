import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { fetchAnalysisRun } from '@/lib/analysis-runs';
import { flowJson } from '@/lib/flow-api';
import { AnalysisResult } from './analysis-result';
import { choiceSaveBody } from './choice-save-panel';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(),
}));

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock('@/lib/analysis-runs', () => ({
  fetchAnalysisRun: jest.fn(),
  R_CHECK_POLL_MS: 2000,
  rCheckPhase: () => 'checking',
}));

jest.mock('@/lib/adopt-derived-dataset', () => ({
  adoptDerivedDataset: jest.fn(() => true),
}));

const fetchRun = fetchAnalysisRun as jest.MockedFunction<typeof fetchAnalysisRun>;
const postJson = flowJson as jest.MockedFunction<typeof flowJson>;

const tables = [
  {
    title: 'Preference share',
    columns: ['Item', 'Share'],
    rows: [
      ['North', '40%'],
      ['South', '60%'],
    ],
  },
];

describe('TEN-167 C3 save choice variables', () => {
  beforeEach(() => {
    fetchRun.mockReset();
    postJson.mockReset();
  });

  it('copies the stored MaxDiff columns and keeps every C3 kind', () => {
    const body = choiceSaveBody(
      'maxdiff_hb',
      {
        best_column: 'pick_best',
        worst_column: 'pick_worst',
        respondent_column: 'pid',
        set_columns: ['set_1', 'set_2'],
      },
      [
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
        'rlh_keep',
      ],
      { kAlternatives: 4, segments: 2, rlhCutoff: 0.2 }
    );
    expect(body).toMatchObject({
      analysis_type: 'maxdiff_hb',
      best_column: 'pick_best',
      worst_column: 'pick_worst',
      respondent_column: 'pid',
      set_columns: ['set_1', 'set_2'],
      k_alternatives: 4,
      n_classes: 2,
      rlh_cutoff: 0.2,
    });
    expect(body?.variables).toEqual(
      expect.arrayContaining(['class_membership', 'rlh_keep', 'utilities_min0'])
    );
  });

  it('saves the stored conjoint columns onto a new file', async () => {
    let resolveRun: (value: Awaited<ReturnType<typeof fetchAnalysisRun>>) => void = () => undefined;
    fetchRun.mockImplementation(
      () =>
        new Promise(resolve => {
          resolveRun = resolve;
        })
    );
    postJson.mockResolvedValue({
      dataset_id: 'ds-saved',
      saved_variables: [{ column: 'utility_brand' }, { column: 'choice_class' }],
    });

    render(
      <AnalysisResult
        tables={[
          {
            title: 'Attribute importance',
            columns: ['Attribute', 'Importance'],
            rows: [['Brand', '60%']],
          },
          {
            title: 'Level utilities',
            columns: ['Attribute', 'Level', 'Utility'],
            rows: [['Brand', 'North', '0.2']],
          },
        ]}
        runId="run-hb"
        datasetId="ds-choice"
      />
    );

    expect(screen.queryByTestId('choice-save-panel')).toBeNull();
    resolveRun({
      id: 'run-hb',
      dataset_id: 'ds-choice',
      op: 'conjoint_hb',
      created_at: '',
      report: { tables: [] } as never,
      result: {},
      body: {
        chosen_column: 'picked',
        profile_id_column: 'task',
        attribute_columns: ['brand', 'price'],
        respondent_column: 'resp',
        n_classes: 2,
      },
    });

    await waitFor(() => expect(screen.getByTestId('choice-save-panel')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Save variables' }));
    expect(screen.getByText('Saving variables.')).toBeTruthy();
    await waitFor(() => expect(screen.getByText(/Saved 2 variables/)).toBeTruthy());
    expect(postJson).toHaveBeenCalledWith(
      '/datasets/ds-choice/choice-variables',
      expect.objectContaining({ method: 'POST' })
    );
    const sent = JSON.parse(String((postJson.mock.calls[0][1] as RequestInit).body));
    expect(sent).toMatchObject({
      analysis_type: 'conjoint_hb',
      chosen_column: 'picked',
      task_column: 'task',
      attribute_columns: ['brand', 'price'],
      respondent_column: 'resp',
      n_classes: 2,
    });
    expect(sent.variables).toEqual(
      expect.arrayContaining(['class_membership', 'rlh', 'utilities_mean0'])
    );
    expect(sent.variables).not.toContain('preference_shares');
  });

  it('saves from the stored run file when the card has no dataset id', async () => {
    fetchRun.mockResolvedValue({
      id: 'run-hb',
      dataset_id: 'ds-from-run',
      op: 'maxdiff_hb',
      created_at: '',
      report: { tables: [] } as never,
      result: {},
      body: {
        best_column: 'pick_best',
        worst_column: 'pick_worst',
        respondent_column: 'pid',
      },
    });
    postJson.mockResolvedValue({
      dataset_id: 'ds-saved',
      saved_variables: [{ column: 'choice_rlh' }],
    });
    render(<AnalysisResult tables={tables} runId="run-hb" />);
    await waitFor(() => expect(screen.getByTestId('choice-save-panel')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Save variables' }));
    await waitFor(() => expect(screen.getByText(/Saved 1 variable/)).toBeTruthy());
    expect(postJson).toHaveBeenCalledWith(
      '/datasets/ds-from-run/choice-variables',
      expect.objectContaining({ method: 'POST' })
    );
  });

  it('does not offer a save on a count MaxDiff card', async () => {
    fetchRun.mockResolvedValue({
      id: 'run-count',
      dataset_id: 'ds-choice',
      op: 'maxdiff_mnl',
      created_at: '',
      report: { tables: [] } as never,
      result: {},
      body: { best_column: 'best', worst_column: 'worst' },
    });
    render(<AnalysisResult tables={tables} runId="run-count" datasetId="ds-choice" />);
    await waitFor(() => expect(fetchRun).toHaveBeenCalled());
    expect(screen.queryByTestId('choice-save-panel')).toBeNull();
    expect(screen.queryByText('0 variables')).toBeNull();
  });
});
