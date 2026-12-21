import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { flowJson } from '@/lib/flow-api';
import { ReportEditor } from './report-editor';

const listeners: Array<(message: Record<string, unknown>) => void> = [];

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(),
  flowFetch: jest.fn(async () => ({
    ok: true,
    status: 200,
    statusText: 'OK',
    text: async () => '{}',
  })),
  readableApiError: (text: string) => text,
}));

jest.mock('@/hooks/ui/use-session', () => ({
  wsService: {
    joinProject: jest.fn(),
    sendReportMessage: jest.fn(),
    unsubscribeFromReport: jest.fn(),
    onReportMessage: (callback: (message: Record<string, unknown>) => void) => {
      listeners.push(callback);
      return () => {
        const index = listeners.indexOf(callback);
        if (index >= 0) listeners.splice(index, 1);
      };
    },
    onWsReady: () => () => undefined,
    isSocketOpen: true,
  },
}));

const documentBody = {
  ok: true,
  has_document: true,
  document: {
    pages: [
      {
        id: 'p3',
        title: 'Page 3',
        objects: [
          {
            id: 'box',
            kind: 'text',
            frame: { x: 0.1, y: 0.1, w: 0.6, h: 0.2 },
            text: 'Hello',
            text_style: { font_size_pt: 18, bold: false },
            z_index: 1,
          },
        ],
      },
    ],
    default_labels: { net: 'NET', total: 'Total' },
  },
};

describe('TEN-100 C1 live text', () => {
  it('shows the other person edit in the open text box', async () => {
    (flowJson as jest.Mock).mockImplementation(async (path: string) => {
      if (String(path).includes('/report/document')) return documentBody;
      return {};
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <ReportEditor datasetId="ds-ft" projectId="proj-ft" pins={[]} />
      </QueryClientProvider>
    );
    const box = await screen.findByText('Hello');
    fireEvent.doubleClick(box);
    const editor = await screen.findByTestId('report-inline-text');
    fireEvent.change(editor, { target: { value: 'Hello from Ada' } });
    await waitFor(() => expect(listeners.length).toBeGreaterThan(0));
    listeners.forEach(listener =>
      listener({
        type: 'report_state',
        datasetId: 'ds-ft',
        document: documentBody.document,
        texts: {},
      })
    );
    listeners.forEach(listener =>
      listener({
        type: 'report_text_applied',
        datasetId: 'ds-ft',
        objectId: 'box',
        text: 'Hello from Ada and Bea',
        update: '',
        document: {
          ...documentBody.document,
          pages: [
            {
              ...documentBody.document.pages[0],
              objects: [
                {
                  ...documentBody.document.pages[0].objects[0],
                  text: 'Hello from Ada and Bea',
                },
              ],
            },
          ],
        },
      })
    );
    await waitFor(() =>
      expect(screen.getByTestId('report-inline-text')).toHaveValue('Hello from Ada and Bea')
    );
  });
});
