/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { OtherPlacesPanel } from './other-places-panel';

jest.mock('@/utils/auth', () => ({
  getStytchBearerForTensrApi: () => 'test-token',
}));

const importEnteredTable = jest.fn();
const importPastedData = jest.fn();
const importFromLink = jest.fn();

jest.mock('@/lib/data-import', () => {
  const actual = jest.requireActual('@/lib/data-import');
  return {
    ...actual,
    importEnteredTable: (...args: unknown[]) => importEnteredTable(...args),
    importPastedData: (...args: unknown[]) => importPastedData(...args),
    importFromLink: (...args: unknown[]) => importFromLink(...args),
    importScope: () => 'personal',
  };
});

describe('OtherPlacesPanel entered table', () => {
  beforeEach(() => {
    importEnteredTable.mockReset();
    importPastedData.mockReset();
    importFromLink.mockReset();
  });

  it('shows paste-or-enter-a-table copy and sends pasted numbers as a table', async () => {
    importEnteredTable.mockResolvedValue({
      dataset_id: 'ds-1',
      as_table: true,
      spec_id: 'spec-1',
    });
    const onImported = jest.fn();
    render(
      <OtherPlacesPanel place="entered_table" onCancel={() => undefined} onImported={onImported} />
    );

    expect(screen.getByText('Paste or enter a table')).toBeTruthy();
    expect(screen.getByText(/Already counted numbers/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Choose Excel…' })).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Pasted table'), {
      target: { value: 'Brand\tTotal\nAlpha\t40\nBeta\t60' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add table' }));

    await waitFor(() => expect(importEnteredTable).toHaveBeenCalledTimes(1));
    expect(importEnteredTable.mock.calls[0][1]).toMatchObject({
      text: 'Brand\tTotal\nAlpha\t40\nBeta\t60',
      scope: 'personal',
    });
    expect(onImported).toHaveBeenCalledWith(
      expect.objectContaining({ dataset_id: 'ds-1', as_table: true })
    );
    expect(importPastedData).not.toHaveBeenCalled();
  });

  it('still pastes respondent rows through the data route', async () => {
    importPastedData.mockResolvedValue({ dataset_id: 'ds-2' });
    render(<OtherPlacesPanel place="paste" onCancel={() => undefined} onImported={jest.fn()} />);
    fireEvent.change(screen.getByLabelText('Pasted data'), {
      target: { value: 'id,score\n1,9\n2,6' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add data' }));
    await waitFor(() => expect(importPastedData).toHaveBeenCalled());
    expect(importEnteredTable).not.toHaveBeenCalled();
  });

  it('refuses an empty entered table before calling the API', async () => {
    render(
      <OtherPlacesPanel place="entered_table" onCancel={() => undefined} onImported={jest.fn()} />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Add table' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(importEnteredTable).not.toHaveBeenCalled();
  });
});
