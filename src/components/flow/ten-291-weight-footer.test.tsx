/**
 * TEN-291 Muse: the footer names the active weight and labels the base.
 * Themes opens on that weight instead of Unweighted.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { tableBaseCopy } from '@/components/flow/table-base';

const flowJson = jest.fn();

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), prefetch: jest.fn() }),
}));

jest.mock('@/lib/flow-api', () => ({
  flowJson: (...args: unknown[]) => flowJson(...args),
  flowFetch: jest.fn(),
}));

import { ThemesPanel } from '@/components/flow/survey-screens';

const WEIGHT_LABEL = 'Design weight';

function metadata() {
  return {
    active_weight_column: 'design_weight',
    weight_columns: ['design_weight'],
    columns: [
      {
        name: 'sat_reason',
        label: 'Why that score',
        type: 'string',
        open_end: true,
        n_unique: 40,
      },
      {
        name: 'sat_reason_themes',
        label: 'Why that score themes',
        source_text_column: 'sat_reason',
        coded_multi: true,
        producing_operation: 'open_end_coding',
      },
      {
        name: 'design_weight',
        label: WEIGHT_LABEL,
        column_kind: 'weight',
        role: 'weight',
      },
    ],
  };
}

function themeBook(weight: string) {
  const weighted = weight !== 'none';
  return {
    stubs: [
      {
        column: 'sat_reason_themes',
        label: 'Why that score themes',
        source_text_column: 'sat_reason',
      },
    ],
    banner_columns: [{ id: 'total', label: 'Total' }],
    rows: [
      {
        id: 'price',
        label: 'Price',
        cells: [
          {
            banner_id: 'total',
            percent: 40,
            column_unweighted_n: 500,
            column_weighted_n: weighted ? 480 : 500,
          },
        ],
      },
    ],
    respondent_n: 800,
    base_label: weighted ? 'base 480 weighted (unweighted 500)' : 'Unweighted, n = 500',
    weight: weighted
      ? {
          weight_aware: true,
          column: 'design_weight',
          label: WEIGHT_LABEL,
          weighted_n: 480,
          unweighted_n: 500,
        }
      : { weight_aware: false, column: null, label: 'Unweighted', unweighted_n: 500 },
  };
}

describe('TEN-291 footer names the weight and labels the base', () => {
  it('Tables footer keeps Base and the weight name', () => {
    const copy = tableBaseCopy({
      base_label: 'base 480 weighted (unweighted 500)',
      weight: {
        weight_aware: true,
        column: 'design_weight',
        label: WEIGHT_LABEL,
        weighted_n: 480,
        unweighted_n: 500,
      },
    });
    expect(copy.foot).toMatch(/^Base:/);
    expect(copy.foot).toContain('Weight: Design weight');
    expect(copy.foot).toContain('500');
  });

  it('Themes opens on the active weight and shows the labelled footer', async () => {
    const posts: { weight?: string }[] = [];
    flowJson.mockImplementation((path: string, init?: RequestInit) => {
      if (String(path).includes('/metadata')) return Promise.resolve(metadata());
      if (String(path).includes('/tables') && init?.method === 'POST') {
        const body = JSON.parse(String(init.body || '{}')) as { weight?: string };
        posts.push(body);
        return Promise.resolve(themeBook(String(body.weight || 'none')));
      }
      return Promise.resolve({});
    });

    render(<ThemesPanel datasetId="ds-coffee" onSelectCell={() => undefined} />);

    await waitFor(() => expect(posts.length).toBeGreaterThan(0));
    expect(posts[0]?.weight).toBe('design_weight');
    expect(screen.getByLabelText('Weight').textContent).toContain(WEIGHT_LABEL);
    expect(screen.getByLabelText('Weight').textContent).not.toContain('design_weight');
    await waitFor(() => expect(screen.getByText(/Base:.*Weight: Design weight/)).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: 'Text tools' }));
    await waitFor(() =>
      expect(screen.getByLabelText('Weight shares by').textContent).toContain(WEIGHT_LABEL)
    );
  });
});
