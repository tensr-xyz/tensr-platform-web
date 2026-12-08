import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ChatTurnChangesPanel } from './chat-turn-changes';
import { announceProjectVersionRestored, useDatasetVersion } from '@/lib/dataset-version-undo';

jest.mock('@/lib/dataset-version-undo', () => ({
  useDatasetVersion: jest.fn(() => Promise.resolve('v0')),
  setProjectActiveDataset: jest.fn(() => Promise.resolve('v0')),
  announceProjectVersionRestored: jest.fn(),
}));

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(() => Promise.resolve({ ok: true })),
}));

jest.mock('@/hooks/ui/use-toast', () => ({
  toast: jest.fn(),
}));

const restore = useDatasetVersion as jest.Mock;
const announce = announceProjectVersionRestored as jest.Mock;
const { flowJson } = jest.requireMock('@/lib/flow-api') as { flowJson: jest.Mock };

describe('ChatTurnChangesPanel', () => {
  beforeEach(() => {
    restore.mockClear();
    announce.mockClear();
  });

  it('shows the change list with Undo all and per-row Undo', async () => {
    const onRestored = jest.fn();
    render(
      <ChatTurnChangesPanel
        projectId="proj"
        changes={[
          {
            label: 'New question: Age band (3 groups)',
            previousDatasetId: 'v0',
            currentDatasetId: 'v1',
          },
          {
            label: 'Removed 12 respondents',
            previousDatasetId: 'v1',
            currentDatasetId: 'v2',
            seeDropped: true,
          },
        ]}
        responsesHref="/flow/p/proj/responses"
        onRestored={onRestored}
      />
    );

    expect(screen.getByText('2 changes · saved as a new version')).toBeTruthy();
    expect(screen.getByText('New question: Age band (3 groups)')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Undo all' })).toBeTruthy();
    const rowUndos = screen.getAllByRole('button', { name: 'Undo' });
    expect(rowUndos).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'See them' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'See them' }));
    expect(
      screen.getByText(/Those respondents are no longer in the working version/i)
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open Responses' })).toHaveAttribute(
      'href',
      '/flow/p/proj/responses'
    );

    fireEvent.click(rowUndos[0]!);
    await waitFor(() => expect(restore).toHaveBeenCalled());
    expect(restore).toHaveBeenCalledWith({
      projectId: 'proj',
      tipDatasetId: 'v1',
      versionId: 'v0',
    });
    await waitFor(() => expect(onRestored).toHaveBeenCalledWith('v0'));
    expect(await screen.findByText('Undone')).toBeTruthy();
  });

  it.each([
    [
      'one change',
      [{ label: 'New weight: Region', previousDatasetId: 'a', currentDatasetId: 'b' }],
    ],
    [
      'a weight and a version row',
      [
        { label: 'New weight: Age', previousDatasetId: 'p', currentDatasetId: 'q' },
        { label: 'File version switched', previousDatasetId: 'p', currentDatasetId: 'q' },
      ],
    ],
    [
      'two chained edits',
      [
        { label: 'Recoded', previousDatasetId: 'x', currentDatasetId: 'y' },
        { label: 'Raked', previousDatasetId: 'y', currentDatasetId: 'z' },
      ],
    ],
  ])(
    'tells the shell which version is back in use after Undo all on %s',
    async (_name, changes) => {
      restore.mockImplementationOnce(({ versionId }: { versionId: string }) =>
        Promise.resolve(versionId)
      );
      render(<ChatTurnChangesPanel projectId="proj-9" changes={changes} />);
      fireEvent.click(screen.getByRole('button', { name: 'Undo all' }));
      await waitFor(() => expect(announce).toHaveBeenCalledTimes(1));
      expect(announce).toHaveBeenCalledWith('proj-9', changes[0]!.previousDatasetId);
    }
  );

  it('restores a Report revision when the change is a table edit (TEN-174 C2)', async () => {
    flowJson.mockClear();
    const onRestored = jest.fn();
    render(
      <ChatTurnChangesPanel
        projectId="proj"
        changes={[
          {
            label: "Hid “Don't know”; Moved “Very satisfied” to the top",
            operation: 'edit_table',
            previousReportRevisionId: 'rev-9',
            reportDatasetId: 'ds-coffee',
          },
        ]}
        onRestored={onRestored}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(flowJson).toHaveBeenCalled());
    expect(flowJson.mock.calls[0]![0]).toContain(
      '/datasets/ds-coffee/report/revisions/rev-9/restore'
    );
    await waitFor(() => expect(onRestored).toHaveBeenCalledWith('ds-coffee'));
    expect(restore).not.toHaveBeenCalled();
  });

  it('does not announce a version when the restore fails', async () => {
    restore.mockImplementationOnce(() => Promise.reject(new Error('no')));
    const { setProjectActiveDataset } = jest.requireMock('@/lib/dataset-version-undo');
    (setProjectActiveDataset as jest.Mock).mockImplementationOnce(() =>
      Promise.reject(new Error('no'))
    );
    render(
      <ChatTurnChangesPanel
        projectId="proj"
        changes={[{ label: 'Raked', previousDatasetId: 'a', currentDatasetId: 'b' }]}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Undo all' }));
    await waitFor(() => expect(restore).toHaveBeenCalled());
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(announce).not.toHaveBeenCalled();
  });
});
