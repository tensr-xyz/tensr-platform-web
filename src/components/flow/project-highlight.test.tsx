import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ProjectHighlightPanel } from './project-highlight';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(),
}));

import { flowJson } from '@/lib/flow-api';

const mockedFlowJson = flowJson as jest.MockedFunction<typeof flowJson>;

function renderPanel(readOnly = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ProjectHighlightPanel projectId="proj-1" readOnly={readOnly} />
    </QueryClientProvider>
  );
}

describe('ProjectHighlightPanel', () => {
  beforeEach(() => mockedFlowJson.mockReset());

  it.each([
    ['Brand One', 'Brand Two'],
    ['North region', ''],
    ['Heavy users', 'Light users'],
  ])('saves %s with comparator "%s"', async (answer, comparator) => {
    mockedFlowJson
      .mockResolvedValueOnce({ project: { highlight: { answer: '', comparator: '' } } })
      .mockResolvedValueOnce({ project: { highlight: { answer, comparator } } });
    renderPanel();
    await waitFor(() =>
      expect((screen.getByLabelText('Answer to highlight') as HTMLInputElement).disabled).toBe(
        false
      )
    );
    const save = screen.getByRole('button', { name: 'Save highlight' }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);

    fireEvent.change(screen.getByLabelText('Answer to highlight'), { target: { value: answer } });
    if (comparator) {
      fireEvent.change(screen.getByLabelText('Compare with'), { target: { value: comparator } });
    }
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

  it('only offers a comparator once there is an answer', async () => {
    mockedFlowJson.mockResolvedValueOnce({ project: {} });
    renderPanel();
    await waitFor(() =>
      expect((screen.getByLabelText('Answer to highlight') as HTMLInputElement).disabled).toBe(
        false
      )
    );
    expect((screen.getByLabelText('Compare with') as HTMLInputElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Answer to highlight'), { target: { value: 'Alpha' } });
    expect((screen.getByLabelText('Compare with') as HTMLInputElement).disabled).toBe(false);
  });

  it('goes back to automatic by clearing both fields', async () => {
    mockedFlowJson
      .mockResolvedValueOnce({ project: { highlight: { answer: 'Alpha', comparator: 'Beta' } } })
      .mockResolvedValueOnce({ project: { highlight: { answer: '', comparator: '' } } });
    renderPanel();
    await waitFor(() =>
      expect((screen.getByLabelText('Answer to highlight') as HTMLInputElement).value).toBe('Alpha')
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
      project: { highlight: { answer: 'Alpha', comparator: '' } },
    });
    renderPanel(true);
    await waitFor(() =>
      expect((screen.getByLabelText('Answer to highlight') as HTMLInputElement).value).toBe('Alpha')
    );
    expect((screen.getByLabelText('Answer to highlight') as HTMLInputElement).disabled).toBe(true);
    expect(
      (screen.getByRole('button', { name: 'Save highlight' }) as HTMLButtonElement).disabled
    ).toBe(true);
  });
});
