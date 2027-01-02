/**
 * TEN-154 C6: Column orientation draws the bars upward on the page.
 */
import { readFileSync } from 'fs';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { flowJson } from '@/lib/flow-api';
import { ReportEditor } from '@/components/flow/report-editor';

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

describe('TEN-154 C6 column chart on the page', () => {
  it('draws column bars by height', async () => {
    mockedFlowJson.mockImplementation((async (path: string, init?: { method?: string }) => {
      if (String(path).includes('/report/document') && (!init?.method || init.method === 'GET')) {
        return {
          ok: true,
          has_document: true,
          document: {
            pages: [
              {
                id: 'page-a',
                title: 'Finding',
                layout_id: 'blank',
                objects: [
                  {
                    id: 'ch',
                    kind: 'chart',
                    table_spec_id: 'spec-live',
                    chartType: 'column',
                    frame: { x: 0.1, y: 0.2, w: 0.8, h: 0.6 },
                    z_index: 1,
                  },
                ],
              },
            ],
          },
        };
      }
      if (String(path).includes('/tables/spec-live')) {
        return {
          ok: true,
          banner_columns: [{ id: 'total', label: 'Total' }],
          rows: [
            { id: 'yes', label: 'Yes', cells: [{ banner_id: 'total', percent: 60 }] },
            { id: 'no', label: 'No', cells: [{ banner_id: 'total', percent: 40 }] },
          ],
        };
      }
      if (String(path).includes('/tables')) {
        return { ok: true, specs: [{ spec_id: 'spec-live', label: 'Answer' }] };
      }
      return { ok: true };
    }) as typeof flowJson);

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <ReportEditor datasetId="ds-1" pins={[]} />
      </QueryClientProvider>
    );
    const chart = await screen.findByTestId('report-share-chart');
    expect(chart.getAttribute('data-orientation')).toBe('column');
    const bars = await screen.findAllByTestId('report-share-chart-row');
    await waitFor(() => expect(bars.length).toBe(2));
    const fill = bars[0]!.querySelector('.report-editor-chart-bar') as HTMLElement;
    expect(fill.style.height).toBe('60%');
    expect(fill.style.width).toBe('100%');
    const css = readFileSync('src/components/flow/report-editor-chart-settings.css', 'utf8');
    const block = css.slice(css.indexOf("[data-orientation='column']"));
    expect(block).toContain('flex-direction: row');
  });
});
