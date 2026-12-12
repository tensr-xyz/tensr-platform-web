import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  AskerAnswerActions,
  askerFactsShown,
  tablesAsText,
} from '@/components/flow/asker-answer-actions';
import { flowJson } from '@/lib/flow-api';
import { exportResultAsPptx } from '@/lib/output-pptx';

jest.mock('@/lib/flow-api', () => ({ flowJson: jest.fn(() => Promise.resolve({})) }));
jest.mock('@/lib/output-pptx', () => ({ exportResultAsPptx: jest.fn(() => Promise.resolve()) }));

const table = (title: string, rows: string[][]) => ({
  title,
  columns: ['Item', 'Share %'],
  rows,
});

function setup(props: Partial<React.ComponentProps<typeof AskerAnswerActions>> = {}) {
  const setStatus = jest.fn();
  const view = render(
    <AskerAnswerActions
      answer="A short answer."
      tables={[table('One', [['A', '10']])]}
      runId="run-1"
      projectId="proj-1"
      facts={[['Base', '812']]}
      setStatus={setStatus}
      {...props}
    />
  );
  return { setStatus, ...view };
}

describe('Can ask answer actions', () => {
  beforeEach(() => {
    (flowJson as jest.Mock).mockClear();
    (exportResultAsPptx as jest.Mock).mockClear();
    Object.assign(navigator, { clipboard: { writeText: jest.fn() } });
  });

  it('offers the download, copy, how-it-was-worked-out and check actions, and no edit action', () => {
    setup();
    for (const name of [
      'Download slide',
      'Copy table',
      'How was this worked out?',
      'Ask owner to check',
    ]) {
      expect(screen.getByRole('button', { name })).toBeTruthy();
    }
    for (const forbidden of [/save table/i, /add to report/i, /recode/i, /weight/i, /^edit/i]) {
      expect(screen.queryByRole('button', { name: forbidden })).toBeNull();
    }
  });

  it.each([
    [[table('A', [['x', '1']])], 'Item\tShare %\nx\t1'],
    [
      [
        table('A', [
          ['x', '1'],
          ['y', '2'],
        ]),
        table('B', [['z', '3']]),
      ],
      'Item\tShare %\nx\t1\ny\t2\n\nItem\tShare %\nz\t3',
    ],
    [[], ''],
  ])('copies the tables as tab-separated text (%#)', (tables, expected) => {
    expect(tablesAsText(tables)).toBe(expected);
  });

  it('copies the table text on click, and only when there is a table', () => {
    setup({
      tables: [
        table('A', [
          ['x', '1'],
          ['y', '2'],
        ]),
      ],
    });
    fireEvent.click(screen.getByRole('button', { name: 'Copy table' }));
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('Item\tShare %\nx\t1\ny\t2');
  });

  it('hides table actions when the answer has no table and no saved run', () => {
    // TEN-205 C3 nit: never show greyed Download slide / Copy table after a refusal.
    setup({ tables: [], runId: undefined });
    expect(screen.queryByRole('button', { name: 'Copy table' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Download slide' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Copy answer' })).toBeTruthy();
  });

  it.each([
    [{ runId: 'run-9', tables: [] as never[] }],
    [{ runId: undefined, tables: [table('T', [['a', '5']])] }],
  ])('downloads a slide from a saved run or from the shown table (%#)', async override => {
    const { setStatus } = setup({ lead: 'Lead sentence', ...override });
    fireEvent.click(screen.getByRole('button', { name: 'Download slide' }));
    await waitFor(() => expect(exportResultAsPptx).toHaveBeenCalled());
    const args = (exportResultAsPptx as jest.Mock).mock.calls[0][0];
    expect(args.runId).toBe(override.runId);
    expect(args.lead).toBe('Lead sentence');
    await waitFor(() => expect(setStatus).toHaveBeenLastCalledWith('Slide downloaded.'));
  });

  it('says why a slide could not be downloaded', async () => {
    (exportResultAsPptx as jest.Mock).mockRejectedValueOnce(new Error('This result has no table.'));
    const { setStatus } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Download slide' }));
    await waitFor(() => expect(setStatus).toHaveBeenLastCalledWith('This result has no table.'));
  });

  it('shows only the facts that have a value under "How was this worked out?"', () => {
    expect(
      askerFactsShown([
        ['Audience', 'Heavy users'],
        ['Base', ''],
        ['Weight', '  '],
        ['Test', 'z-test'],
      ])
    ).toEqual([
      ['Audience', 'Heavy users'],
      ['Test', 'z-test'],
    ]);
    setup({
      facts: [
        ['Audience', 'Parents'],
        ['Base', '640'],
        ['Weight', ''],
      ],
    });
    expect(screen.queryByText('Parents')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'How was this worked out?' }));
    expect(screen.getByText('Parents')).toBeTruthy();
    expect(screen.getByText('640')).toBeTruthy();
    expect(screen.queryByText('Weight')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'How was this worked out?' }));
    expect(screen.queryByText('Parents')).toBeNull();
  });

  it('falls back to a plain line when the answer carries no facts', () => {
    setup({ facts: [] });
    fireEvent.click(screen.getByRole('button', { name: 'How was this worked out?' }));
    expect(screen.getByText(/project weight/)).toBeTruthy();
  });

  it.each([
    ['proj-77', 'chat-1'],
    ['p2', '9f2c0d7e-aa11-4c1b'],
    ['study', 'a'],
  ])('flags the chat for the owner once (%s, %s)', async (projectId, sessionId) => {
    const onAsked = jest.fn();
    const { setStatus } = setup({ projectId, sessionId, onAsked });
    const button = screen.getByRole('button', { name: 'Ask owner to check' }) as HTMLButtonElement;
    fireEvent.click(button);
    await waitFor(() => expect(screen.getByText('Sent to the owner')).toBeTruthy());
    expect((flowJson as jest.Mock).mock.calls[0][0]).toBe(
      `/api/projects/${projectId}/sessions/${sessionId}/ask-owner-to-check`
    );
    expect(setStatus).toHaveBeenCalledWith('Sent to the owner to check.');
    expect(onAsked).toHaveBeenCalledTimes(1);
    expect(button.disabled).toBe(true);
  });

  it('shows a chat that was already flagged as asked, without a second request', () => {
    setup({ sessionId: 'chat-1', alreadyAsked: true });
    expect(screen.getByText('Sent to the owner')).toBeTruthy();
    const button = screen.getByRole('button', { name: 'Ask owner to check' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    fireEvent.click(button);
    expect(flowJson).not.toHaveBeenCalled();
  });

  it('cannot ask before the chat has a saved session', () => {
    setup({ sessionId: null });
    const button = screen.getByRole('button', { name: 'Ask owner to check' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
  });

  it('says the plain reason when the owner could not be asked', async () => {
    (flowJson as jest.Mock).mockRejectedValueOnce(new Error('That chat is not yours.'));
    const { setStatus } = setup({ sessionId: 'chat-1' });
    fireEvent.click(screen.getByRole('button', { name: 'Ask owner to check' }));
    await waitFor(() => expect(setStatus).toHaveBeenLastCalledWith('That chat is not yours.'));
    expect(screen.queryByText('Sent to the owner')).toBeNull();
  });
});
