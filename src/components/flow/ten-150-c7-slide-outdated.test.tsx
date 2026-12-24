/** TEN-150 C7: a report slide whose table could not re-run shows Outdated and Update. */

import type { ReactElement } from 'react';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { flowJson } from '@/lib/flow-api';
import { ReportEditor } from './report-editor';

jest.mock('@/lib/flow-api', () => {
  const flowJson = jest.fn();
  const flowFetch = jest.fn(async (path: string, init?: RequestInit) => {
    const body = await flowJson(path, {
      method: init?.method,
      body: typeof init?.body === 'string' ? init.body : undefined,
    });
    return {
      ok: true,
      status: 200,
      statusText: 'OK',
      text: async () => JSON.stringify(body ?? {}),
    };
  });
  return {
    flowJson,
    flowFetch,
    readableApiError: (text: string, statusText = '', status = 0) =>
      text.trim() || statusText.trim() || `Request failed (${status})`,
  };
});

const mockedFlowJson = flowJson as jest.MockedFunction<typeof flowJson>;

const documentWithRegionTable = {
  ok: true,
  has_document: true,
  document: {
    pages: [
      {
        id: 'page-1',
        title: 'Page 1',
        layout_id: 'headline_table',
        objects: [
          {
            id: 'table-t1',
            kind: 'table',
            table_spec_id: 'spec-sat-region',
            frame: { x: 0.08, y: 0.2, w: 0.84, h: 0.6 },
            z_index: 1,
          },
        ],
      },
    ],
    default_labels: { net: 'NET', total: 'Total' },
  },
};

function renderEditor(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe('TEN-150 C7 report slide', () => {
  it('shows Outdated and Update when Region was left unpicked and the table cannot re-run', async () => {
    mockedFlowJson.mockImplementation(async (path: string) => {
      const url = String(path);
      if (url.includes('/report/document')) return documentWithRegionTable;
      if (/\/datasets\/[^/]+\/tables(\?.*)?$/.test(url)) {
        return {
          ok: true,
          saved_work_unmatched: ['Region'],
          specs: [
            {
              spec_id: 'spec-sat-region',
              id: 'spec-sat-region',
              label: 'How satisfied are you with Brew & Co overall? by Region',
              number: 1,
              missing_questions: ['Region'],
            },
          ],
        };
      }
      if (url.includes('/tables/spec-sat-region')) {
        throw Object.assign(new Error('Could not open that saved table.'), { status: 500 });
      }
      return { ok: true };
    });

    const onUpdate = jest.fn();
    renderEditor(
      <ReportEditor datasetId="ds-wave2" pins={[]} staleSpecIds={[]} onUpdateOutdated={onUpdate} />
    );

    expect(await screen.findByTestId('report-editor-table-error')).toBeTruthy();
    expect(screen.getByText(/Couldn't load this table/i)).toBeTruthy();
    expect(await screen.findByTestId('report-slide-outdated')).toBeTruthy();
    expect(screen.getByText('Outdated')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Update' })).toBeTruthy();
  });
});
