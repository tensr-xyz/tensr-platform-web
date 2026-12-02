import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SharePagesDialog } from './share-pages-dialog';

jest.mock('@/lib/flow-api', () => ({ flowJson: jest.fn() }));

const flowJson = jest.requireMock('@/lib/flow-api').flowJson as jest.Mock;

function mockReport(pages: Record<string, unknown>[]) {
  flowJson.mockImplementation((path: string, init?: { method?: string; body?: string }) => {
    if (path.endsWith('/report/document')) return Promise.resolve({ document: { pages } });
    if (path.endsWith('/report/page-visibility') && init?.method === 'PATCH') {
      const ids = JSON.parse(String(init.body)).shared_page_ids as string[];
      return Promise.resolve({ shared_count: ids.length, total_count: pages.length });
    }
    return Promise.resolve({});
  });
}

const t = (id: string) => ({ objects: [{ table_spec_id: id }] });

describe('SharePagesDialog', () => {
  beforeEach(() => flowJson.mockReset());

  it.each([
    {
      name: 'board pages only',
      pages: [
        { id: 's1', title: 'Executive summary', section: 'Summary' },
        { id: 'i1', title: 'Awareness', section: 'Insights' },
        { id: 'a1', title: 'Q1 age', section: 'Appendix', ...t('t1') },
        { id: 'a2', title: 'Q2 region', section: 'Appendix', ...t('t2') },
      ],
      expected: ['s1', 'i1'],
      label: '2 of 4 pages shared',
    },
    {
      name: 'insights deck',
      pages: [
        { id: 'i1', title: 'Awareness', section: 'Insights' },
        { id: 'i2', title: 'Switching', section: 'Insights' },
        { id: 'a1', title: 'Q1 age', section: 'Appendix', ...t('t1') },
      ],
      expected: ['i1', 'i2'],
      label: '2 of 3 pages shared',
    },
  ])('saves the ticked pages for $name', async ({ pages, expected, label }) => {
    mockReport(pages);
    const onSaved = jest.fn();
    const onClose = jest.fn();
    render(<SharePagesDialog datasetId="ds1" onClose={onClose} onSaved={onSaved} />);
    await screen.findByText('Insights');
    fireEvent.click(screen.getByRole('button', { name: 'Everything but the appendix' }));
    expect(await screen.findByText(label)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save pages' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const patch = flowJson.mock.calls.find(call => call[1]?.method === 'PATCH');
    expect(JSON.parse(patch[1].body).shared_page_ids).toEqual(expected);
    expect(onSaved).toHaveBeenCalledWith({ shared: expected.length, total: pages.length });
    expect(onClose).toHaveBeenCalled();
  });

  it('will not save with nothing ticked', async () => {
    mockReport([{ id: 'i1', title: 'Awareness', section: 'Insights' }]);
    render(<SharePagesDialog datasetId="ds1" onClose={jest.fn()} onSaved={jest.fn()} />);
    fireEvent.click(await screen.findByLabelText('Share Awareness'));
    expect(screen.getByText('Pick at least one page to share')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save pages' })).toBeDisabled();
  });

  it('says so when the report has no pages', async () => {
    mockReport([]);
    render(<SharePagesDialog datasetId="ds1" onClose={jest.fn()} onSaved={jest.fn()} />);
    expect(await screen.findByText(/no pages yet/i)).toBeInTheDocument();
  });
});
