import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { CodeFrameRail, polarityThemePairs } from './code-frame-rail';

const flowJson = jest.fn();

jest.mock('@/lib/flow-api', () => ({
  flowJson: (...args: unknown[]) => flowJson(...args),
}));

jest.mock('@/hooks/api/use-project-data', () => ({
  useOptionalQueryClient: () => null,
}));

const themes = [
  'Coffee quality: positive',
  'Coffee quality: negative',
  'Friendly staff: positive',
  'High prices: negative',
  'Quick service: positive',
];

function renderRail(
  extra: {
    projectId?: string;
    datasetId?: string;
  } = {}
) {
  return render(
    <CodeFrameRail
      datasetId={extra.datasetId === undefined ? 'ds-1' : extra.datasetId}
      projectId={extra.projectId}
      column="why_codes"
      title="Why score themes"
      question="Why score"
      textColumn="why"
      values={themes}
      texts={themes.map(label => `sample for ${label}`)}
    />
  );
}

describe('CodeFrameRail Merge (TEN-148 C5)', () => {
  beforeEach(() => {
    flowJson.mockReset();
    flowJson.mockImplementation(async (path: string) => {
      if (String(path).includes('/columns/')) {
        return {
          counts: Object.fromEntries(themes.map((label, i) => [String(i + 1), i + 3])),
          value_labels: Object.fromEntries(themes.map((label, i) => [String(i + 1), label])),
          n: 40,
          answered_n: 40,
          missing: 0,
          locked_counts: {},
        };
      }
      if (String(path).endsWith('/codes/merge/preview')) {
        return {
          source: { label: 'Coffee quality: negative', person_count: 6, passage_count: 6 },
          targets: [{ id: '1', label: 'Coffee quality: positive', counts_label: '19' }],
          effect: { headline: 'What changes', summary: 'Merged.', passages_to_reassign: 6 },
          next_frame_version: 2,
        };
      }
      if (String(path).endsWith('/open-end/frame')) {
        return { ok: true };
      }
      return {};
    });
  });

  it('shows Merge beside Rename/Split after ticking two themes', async () => {
    renderRail({ projectId: 'proj-1' });
    // Wait for the file-wide page so checkbox ids match the settled frame.
    await waitFor(() => {
      expect(screen.getByText(/% of 40/)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('checkbox', { name: 'Coffee quality: positive' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Coffee quality: negative' }));

    await waitFor(() => {
      expect(screen.getByText('2 themes selected')).toBeInTheDocument();
    });
    expect(screen.getAllByRole('button', { name: 'Merge' }).length).toBeGreaterThanOrEqual(1);

    // QA looked at Rename / Split / Lock — Merge must live in that action row too.
    if (!document.querySelector('.code-frame-open')) {
      fireEvent.click(screen.getByRole('button', { name: /^Coffee quality: positive$/ }));
    }
    await waitFor(() => {
      expect(document.querySelector('.code-frame-open')).toBeTruthy();
    });
    const detail = document.querySelector('.code-frame-open') as HTMLElement;
    expect(within(detail).getByRole('button', { name: 'Rename' })).toBeInTheDocument();
    expect(within(detail).getByRole('button', { name: 'Split' })).toBeInTheDocument();
    expect(within(detail).getByRole('button', { name: 'Merge' })).toBeEnabled();
  });

  it('offers a Merge positive and negative switch that merges polarity pairs', async () => {
    renderRail({ projectId: 'proj-1' });
    await waitFor(() => {
      expect(screen.getByText(/% of 40/)).toBeInTheDocument();
      expect(
        screen.getByRole('checkbox', { name: 'Merge positive and negative' })
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('checkbox', { name: 'Merge positive and negative' }));

    await waitFor(() => {
      const frameCalls = flowJson.mock.calls.filter(call =>
        String(call[0]).endsWith('/open-end/frame')
      );
      const bodies = frameCalls.map(call => JSON.parse(String(call[1]?.body || '{}')));
      expect(bodies.filter(body => body.action === 'merge').length).toBeGreaterThanOrEqual(1);
      expect(bodies.filter(body => body.action === 'rename').length).toBeGreaterThanOrEqual(1);
    });
    expect(await screen.findByText(/Merged \d+ positive\/negative pair/)).toBeInTheDocument();
  });

  it.each([
    {
      a: 'Coffee quality: positive',
      b: 'Coffee quality: negative',
    },
    {
      a: 'Friendly staff: positive',
      b: 'High prices: negative',
    },
    {
      a: 'Quick service: positive',
      b: 'Coffee quality: negative',
    },
  ])('enables Merge for any two ticked themes ($a + $b)', async ({ a, b }) => {
    renderRail({ projectId: undefined });
    await waitFor(() => {
      expect(screen.getByRole('checkbox', { name: a })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('checkbox', { name: a }));
    fireEvent.click(screen.getByRole('checkbox', { name: b }));
    expect(screen.getByText('2 themes selected')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Merge' })).toBeEnabled();
  });
});

describe('polarityThemePairs', () => {
  it.each([
    {
      labels: ['Coffee: positive', 'Coffee: negative', 'Price'],
      stems: ['Coffee'],
    },
    {
      labels: ['Staff — positive', 'Staff — negative', 'Queues: negative'],
      stems: ['Staff'],
    },
    {
      labels: ['Value: Positive', 'Value: Negative', 'Speed: positive'],
      stems: ['Value'],
    },
  ])('pairs polarity themes for $stems', ({ labels, stems }) => {
    const pairs = polarityThemePairs(labels.map((label, i) => ({ id: `c${i}`, label })));
    expect(pairs.map(pair => pair.stem)).toEqual(stems);
    for (const pair of pairs) {
      expect(pair.positive.label.toLowerCase()).toContain('positive');
      expect(pair.negative.label.toLowerCase()).toContain('negative');
    }
  });
});
