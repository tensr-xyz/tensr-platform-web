import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ProjectHighlightPanel } from './project-highlight';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(),
}));

import { flowJson } from '@/lib/flow-api';

const mockedFlowJson = flowJson as jest.MockedFunction<typeof flowJson>;

const ANSWERS = ['Brand One', 'Brand Two', 'North region', 'Heavy users', 'Light users'];

function renderPanel(readOnly = false, answers = ANSWERS) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ProjectHighlightPanel projectId="proj-1" answers={answers} readOnly={readOnly} />
    </QueryClientProvider>
  );
}

async function openAnswerPicker() {
  await waitFor(() =>
    expect(screen.getByRole('combobox', { name: 'Answer to highlight' })).not.toBeDisabled()
  );
  fireEvent.click(screen.getByRole('combobox', { name: 'Answer to highlight' }));
}

describe('ProjectHighlightPanel', () => {
  beforeEach(() => {
    mockedFlowJson.mockReset();
    // Radix Select scrolls the highlighted option into view; jsdom has no scrollIntoView.
    Element.prototype.scrollIntoView = jest.fn();
  });

  it.each([
    ['Brand One', 'Brand Two'],
    ['North region', ''],
    ['Heavy users', 'Light users'],
  ])('picks %s with comparator "%s" from the answer list', async (answer, comparator) => {
    mockedFlowJson
      .mockResolvedValueOnce({ project: { highlight: { answer: '', comparator: '' } } })
      .mockResolvedValueOnce({ project: { highlight: { answer, comparator } } });
    renderPanel();
    await openAnswerPicker();
    fireEvent.click(await screen.findByRole('option', { name: answer }));
    if (comparator) {
      fireEvent.click(screen.getByRole('combobox', { name: 'Compare with' }));
      fireEvent.click(await screen.findByRole('option', { name: comparator }));
    }
    const save = screen.getByRole('button', { name: 'Save highlight' }) as HTMLButtonElement;
    expect(save.disabled).toBe(false);
    fireEvent.click(save);
    await waitFor(() =>
      expect(mockedFlowJson).toHaveBeenCalledWith(
        '/api/projects/proj-1',
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ highlight: { answer, comparator } }),
        })
      )
    );
  });

  it('lists answers from the file instead of a free-text field', async () => {
    mockedFlowJson.mockResolvedValueOnce({ project: {} });
    renderPanel();
    await openAnswerPicker();
    const list = await screen.findByRole('listbox');
    expect(within(list).getByRole('option', { name: 'Automatic · the top answer' })).toBeTruthy();
    expect(within(list).getByRole('option', { name: 'Brand One' })).toBeTruthy();
    expect(within(list).getByRole('option', { name: 'Heavy users' })).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: 'Answer to highlight' })).toBeNull();
  });

  it('only offers a comparator once there is an answer', async () => {
    mockedFlowJson.mockResolvedValueOnce({ project: {} });
    renderPanel();
    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'Answer to highlight' })).not.toBeDisabled()
    );
    expect(screen.getByRole('combobox', { name: 'Compare with' })).toBeDisabled();
    await openAnswerPicker();
    fireEvent.click(await screen.findByRole('option', { name: 'Brand One' }));
    expect(screen.getByRole('combobox', { name: 'Compare with' })).not.toBeDisabled();
  });

  it('goes back to automatic by clearing both fields', async () => {
    mockedFlowJson
      .mockResolvedValueOnce({
        project: { highlight: { answer: 'Brand One', comparator: 'Brand Two' } },
      })
      .mockResolvedValueOnce({ project: { highlight: { answer: '', comparator: '' } } });
    renderPanel();
    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'Answer to highlight' })).toHaveTextContent(
        'Brand One'
      )
    );
    fireEvent.click(screen.getByRole('button', { name: 'Back to automatic' }));
    await waitFor(() =>
      expect(mockedFlowJson).toHaveBeenLastCalledWith(
        '/api/projects/proj-1',
        expect.objectContaining({
          body: JSON.stringify({ highlight: { answer: '', comparator: '' } }),
        })
      )
    );
  });

  it('is read-only for askers', async () => {
    mockedFlowJson.mockResolvedValueOnce({
      project: { highlight: { answer: 'Brand One', comparator: '' } },
    });
    renderPanel(true);
    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'Answer to highlight' })).toHaveTextContent(
        'Brand One'
      )
    );
    expect(screen.getByRole('combobox', { name: 'Answer to highlight' })).toBeDisabled();
    expect(
      (screen.getByRole('button', { name: 'Save highlight' }) as HTMLButtonElement).disabled
    ).toBe(true);
  });
});
