import { render, screen, waitFor } from '@testing-library/react';
import { ThemesPanel } from './survey-screens';

const flowJson = jest.fn();

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
}));

jest.mock('@/lib/flow-api', () => ({
  flowJson: (...args: unknown[]) => flowJson(...args),
  flowFetch: jest.fn(),
}));

const coffeeColumns = [
  {
    name: 'sat_reason',
    label: 'Why did you give that satisfaction score?',
    type: 'string',
    measure: 'nominal',
    n_unique: 16,
    n_rows: 800,
  },
  {
    name: 'sat_reason_themes_main',
    label: 'Why did you give that satisfaction score? themes (main theme)',
    type: 'string',
    source_text_column: 'sat_reason',
    first_theme_of: 'sat_reason',
    n_unique: 8,
    n_rows: 800,
  },
  {
    name: 'region',
    label: 'Region',
    type: 'categorical',
    measure: 'nominal',
    value_labels: { '1': 'North', '2': 'South' },
    n_unique: 2,
    n_rows: 800,
  },
];

describe('ThemesPanel coding tools', () => {
  beforeEach(() => {
    flowJson.mockReset();
    flowJson.mockImplementation(async (path: string) => {
      if (String(path).endsWith('/metadata')) return { columns: coffeeColumns };
      return { rows: [], stubs: [] };
    });
  });

  it('keeps Code themes, Score answers, and Advanced text on for repeated satisfaction reasons', async () => {
    render(<ThemesPanel datasetId="ds-coffee" onSelectCell={() => undefined} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Code themes' })).toBeEnabled();
    });
    expect(screen.getByRole('button', { name: 'Score answers' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Advanced text' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Code themes' })).toHaveAttribute(
      'title',
      'Propose themes and code the open end'
    );
  });

  it('leaves Code themes off when the file only has a short region list', async () => {
    flowJson.mockImplementation(async (path: string) => {
      if (String(path).endsWith('/metadata')) {
        return {
          columns: [
            {
              name: 'region_text',
              label: 'Region',
              type: 'string',
              measure: 'nominal',
              n_unique: 5,
              n_rows: 800,
            },
          ],
        };
      }
      return { rows: [], stubs: [] };
    });
    render(<ThemesPanel datasetId="ds-closed" onSelectCell={() => undefined} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Code themes' })).toBeDisabled();
    });
    expect(screen.getByRole('button', { name: 'Code themes' })).toHaveAttribute(
      'title',
      'No open-end answers in this file'
    );
  });
});
