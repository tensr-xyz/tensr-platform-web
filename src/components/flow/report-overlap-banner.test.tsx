/**
 * TEN-299 C3: Slides shows "Objects overlap. Tidy layout" when a page is crushed
 * into one strip, and Tidy reflows it. Matches Paper artboard
 * "TEN-299 · Slides · Objects overlap. Tidy layout".
 */

import type { ReactElement } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { flowJson } from '@/lib/flow-api';
import { ReportEditor } from './report-editor';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(),
}));

const mockedFlowJson = flowJson as jest.MockedFunction<typeof flowJson>;

const collapsedDocument = {
  ok: true,
  has_document: true,
  document: {
    pages: [
      {
        id: 'reach',
        title: 'Reach overview',
        layout_id: 'title_and_content',
        objects: [
          {
            id: 'title',
            kind: 'text',
            text: 'Reach overview',
            text_style: { font_size_pt: 22, bold: true },
            frame: { x: 0.06, y: 0.06, w: 0.88, h: 0.1 },
            z_index: 1,
          },
          {
            id: 'table-a',
            kind: 'table',
            table_spec_id: 'spec-live',
            frame: { x: 0.08, y: 0.88, w: 0.84, h: 0.12 },
            z_index: 2,
          },
          // Distinct source key (QA class): previous tidy kept both and left overlap.
          {
            id: 'table-b',
            kind: 'table',
            table_spec_id: 'spec-reach-compare',
            frame: { x: 0.08, y: 0.88, w: 0.84, h: 0.12 },
            z_index: 3,
          },
          {
            id: 'live',
            kind: 'text',
            text: 'Reach is highest in the lead market.',
            frame: { x: 0.08, y: 0.88, w: 0.84, h: 0.12 },
            z_index: 4,
          },
          {
            id: 'note',
            kind: 'shape',
            shape_type: 'callout',
            text: 'Add a note',
            frame: { x: 0.08, y: 0.88, w: 0.84, h: 0.12 },
            z_index: 5,
          },
          {
            id: 'base-a',
            kind: 'text',
            text: 'Sample size',
            frame: { x: 0.08, y: 0.9, w: 0.84, h: 0.055 },
            binding: { kind: 'sample_size', auto: true, source_object_id: 'table-a' },
            z_index: 6,
          },
          {
            id: 'base-b',
            kind: 'text',
            text: 'Sample size',
            frame: { x: 0.08, y: 0.9, w: 0.84, h: 0.055 },
            binding: { kind: 'sample_size', auto: true, source_object_id: 'table-b' },
            z_index: 7,
          },
        ],
      },
    ],
    default_labels: { net: 'NET', total: 'Total' },
  },
};

async function flowImpl(path: string, init?: { method?: string; body?: string }) {
  if (String(path).includes('/tables/spec-live')) {
    return {
      ok: true,
      title: 'Financial Times × Country',
      banner_columns: [{ id: 'total', label: 'Total' }],
      rows: [
        {
          id: 'reach',
          label: 'Reach',
          cells: [{ banner_id: 'total', percent: 42 }],
        },
      ],
    };
  }
  if (/\/datasets\/[^/]+\/tables(\?.*)?$/.test(String(path))) {
    return { ok: true, specs: [{ spec_id: 'spec-live', label: 'Financial Times × Country' }] };
  }
  if (String(path).includes('/report/document') && (!init?.method || init.method === 'GET')) {
    return collapsedDocument;
  }
  if (init?.method === 'PUT') {
    return { ok: true, document: JSON.parse(String(init.body || '{}')).document, n_pages: 1 };
  }
  return { ok: true };
}

function renderEditor(ui: ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
  mockedFlowJson.mockImplementation(flowImpl as typeof flowJson);
});

describe('TEN-299 overlap tidy banner', () => {
  it('shows Objects overlap and Tidy layout on a collapsed page, then clears after tidy', async () => {
    renderEditor(<ReportEditor datasetId="ds-overlap" />);
    const banner = await screen.findByTestId('report-overlap-banner');
    expect(banner).toHaveTextContent('Objects overlap.');
    const tidy = screen.getByTestId('report-tidy-layout');
    expect(tidy).toHaveTextContent('Tidy layout');

    fireEvent.click(tidy);

    await waitFor(() => {
      expect(screen.queryByTestId('report-overlap-banner')).not.toBeInTheDocument();
    });
  });

  it('does not show the banner on a readable page', async () => {
    mockedFlowJson.mockImplementation(async (path, init) => {
      if (String(path).includes('/report/document') && (!init?.method || init.method === 'GET')) {
        return {
          ok: true,
          has_document: true,
          document: {
            pages: [
              {
                id: 'ok',
                title: 'Readable',
                objects: [
                  {
                    id: 't',
                    kind: 'text',
                    text: 'Title',
                    text_style: { font_size_pt: 22, bold: true },
                    frame: { x: 0.06, y: 0.06, w: 0.88, h: 0.1 },
                  },
                  {
                    id: 'tbl',
                    kind: 'table',
                    table_spec_id: 'spec-live',
                    frame: { x: 0.06, y: 0.2, w: 0.88, h: 0.55 },
                  },
                ],
              },
            ],
          },
        };
      }
      return flowImpl(String(path), init);
    });
    renderEditor(<ReportEditor datasetId="ds-ok" />);
    await screen.findByText('Title');
    expect(screen.queryByTestId('report-overlap-banner')).not.toBeInTheDocument();
  });
});
