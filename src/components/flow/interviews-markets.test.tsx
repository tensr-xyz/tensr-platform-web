/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  BULK_TRANSCRIBE_LABEL,
  BULK_TRANSLATE_LABEL,
  InterviewsMarketsPanel,
  marketPaletteActions,
} from './interviews-markets';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(),
}));

import { flowJson } from '@/lib/flow-api';

const mockedFlowJson = flowJson as jest.MockedFunction<typeof flowJson>;

function overview() {
  return {
    market_count: 3,
    interview_count: 6,
    summary: '3 markets · 6 interviews',
    markets: [
      {
        id: 'm1',
        label: 'North',
        code: 'NO',
        segment: 'Market = NO',
        interview_count: 2,
        interview_ids: ['a', 'b'],
        guide_filename: 'shared.md',
        transcribed: '2 of 2',
        english_alongside: 'not needed',
      },
      {
        id: 'm2',
        label: 'Central',
        code: 'CE',
        segment: 'Market = CE',
        interview_count: 2,
        interview_ids: ['c', 'd'],
        guide_filename: 'central.md',
        transcribed: '2 of 2',
        english_alongside: '1 of 2 · 1 running',
      },
      {
        id: 'm3',
        label: 'South',
        code: 'SO',
        segment: 'Market = SO',
        interview_count: 2,
        interview_ids: ['e', 'f'],
        guide_filename: 'shared.md',
        transcribed: '2 of 2',
        english_alongside: '2 of 2',
      },
    ],
  };
}

function grid() {
  return {
    themes: ['Trust'],
    footnote: 'x of y = interviews coded with that theme · not sig-tested',
    rows: [
      {
        kind: 'all',
        label: 'All markets',
        cells: { Trust: { hit: 3, base: 6, label: '3 of 6' } },
      },
      {
        kind: 'market',
        id: 'm1',
        label: 'North',
        cells: { Trust: { hit: 1, base: 2, label: '1 of 2' } },
      },
      {
        kind: 'market',
        id: 'm2',
        label: 'Central',
        cells: { Trust: { hit: 1, base: 2, label: '1 of 2' } },
      },
      {
        kind: 'market',
        id: 'm3',
        label: 'South',
        cells: { Trust: { hit: 1, base: 2, label: '1 of 2' } },
      },
    ],
  };
}

beforeEach(() => {
  mockedFlowJson.mockImplementation(async (url: string, init?: RequestInit) => {
    if (url.endsWith('/markets') && (!init || !init.method || init.method === 'GET')) {
      return overview() as never;
    }
    if (url.endsWith('/markets') && init?.method === 'POST') {
      return overview() as never;
    }
    if (url.endsWith('/interviews')) {
      return {
        interviews: [
          { id: 'a', display_label: 'P01' },
          { id: 'b', display_label: 'P02' },
        ],
      } as never;
    }
    if (url.includes('/markets/') && url.endsWith('/interviews') && init?.method === 'POST') {
      return { assigned: 2 } as never;
    }
    if (url.includes('/markets/grid')) return grid() as never;
    if (url.includes('/markets/compare')) {
      return {
        answer:
          'Where do markets differ on Trust?\nTrust is highest in North (1 of 2) and lowest in Central (1 of 2).\n· North: 1 of 2\n· Central: 1 of 2\n· South: 1 of 2',
      } as never;
    }
    if (url.includes('/bulk-translate') || url.includes('/bulk-transcribe')) {
      return { translated: 2, started: 2 } as never;
    }
    return {} as never;
  });
});

afterEach(() => {
  jest.clearAllMocks();
});

describe('InterviewsMarketsPanel (L1)', () => {
  it('shows three market rows and a grid with one row per market', async () => {
    render(<InterviewsMarketsPanel projectId="proj-1" />);
    expect(await screen.findByRole('heading', { name: 'Markets' })).toBeInTheDocument();
    expect(await screen.findByRole('table', { name: 'Markets' })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getAllByText(/North/).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/Central/).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/South/).length).toBeGreaterThan(0);
    });
    expect(screen.getByText('Grid · one row per market')).toBeInTheDocument();
    expect(await screen.findByText('All markets')).toBeInTheDocument();
    expect(screen.getAllByText(/Market = NO/).length).toBeGreaterThan(0);
  });

  it('⌘K bar offers bulk translate and bulk transcribe for the selected market', async () => {
    const onBulkTranslate = jest.fn().mockResolvedValue(undefined);
    render(<InterviewsMarketsPanel projectId="proj-1" onBulkTranslate={onBulkTranslate} />);
    expect(await screen.findByText(BULK_TRANSLATE_LABEL)).toBeInTheDocument();
    expect(screen.getByText(BULK_TRANSCRIBE_LABEL)).toBeInTheDocument();
    fireEvent.click(screen.getByText(BULK_TRANSLATE_LABEL));
    await waitFor(() => expect(onBulkTranslate).toHaveBeenCalledWith(['a', 'b']));
  });

  it('adds a market from the Markets page', async () => {
    render(<InterviewsMarketsPanel projectId="proj-1" />);
    expect(await screen.findByRole('button', { name: 'Add market' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('New market name'), { target: { value: 'West' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add market' }));
    await waitFor(() => {
      expect(mockedFlowJson).toHaveBeenCalledWith(
        '/api/projects/proj-1/markets',
        expect.objectContaining({ method: 'POST' })
      );
    });
    const post = mockedFlowJson.mock.calls.find(
      call =>
        call[0] === '/api/projects/proj-1/markets' &&
        (call[1] as RequestInit | undefined)?.method === 'POST'
    );
    const body = JSON.parse(String((post?.[1] as RequestInit | undefined)?.body || '{}')) as {
      markets?: Array<{ label?: string }>;
    };
    expect(body.markets?.some(row => row.label === 'West')).toBe(true);
  });

  it('compare panel names each market with counts', async () => {
    render(<InterviewsMarketsPanel projectId="proj-1" />);
    expect(await screen.findByLabelText('Compare markets')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText(/North: 1 of 2/)).toBeInTheDocument();
      expect(screen.getByText(/Central: 1 of 2/)).toBeInTheDocument();
      expect(screen.getByText(/South: 1 of 2/)).toBeInTheDocument();
    });
  });
});

describe('marketPaletteActions', () => {
  it('exposes bulk translate and transcribe labels for ⌘K', () => {
    const rows = marketPaletteActions(4);
    expect(rows.map(r => r.name)).toEqual([BULK_TRANSLATE_LABEL, BULK_TRANSCRIBE_LABEL]);
    expect(rows[0]?.hint).toContain('4');
  });
});
