import { render, screen, waitFor } from '@testing-library/react';

import { ChatScopePicker } from './chat-scope-picker';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(),
}));

import { flowJson } from '@/lib/flow-api';

const mocked = flowJson as jest.MockedFunction<typeof flowJson>;

describe('ChatScopePicker', () => {
  beforeAll(() => {
    HTMLElement.prototype.scrollIntoView = jest.fn();
  });

  beforeEach(() => {
    mocked.mockReset();
  });

  it('loads the saved scope on mount so a refresh keeps the chip', async () => {
    const onChange = jest.fn();
    mocked.mockResolvedValue({
      scope: { segments: ['18-34'], concepts: ['pricing'] },
    });

    render(
      <ChatScopePicker
        projectId="proj-1"
        value={{ segments: [], concepts: [] }}
        onChange={onChange}
      />
    );

    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith({
        segments: ['18-34'],
        concepts: ['pricing'],
      })
    );
    expect(mocked).toHaveBeenCalledWith('/api/projects/proj-1/interviews/chat-scope');
  });

  it('shows the chip from the loaded value', () => {
    render(
      <ChatScopePicker projectId="proj-1" value={{ segments: ['18-34'], concepts: ['pricing'] }} />
    );
    expect(screen.getByTestId('chat-scope-chip')).toHaveTextContent('@18-34 · #pricing');
  });

  it('lists the project segment and concept labels from chat-scope', async () => {
    mocked.mockResolvedValue({
      scope: { segments: [], concepts: [] },
      available_segments: ['Night shift', 'Arrival'],
      available_concepts: ['Queue length'],
    });

    render(<ChatScopePicker projectId="proj-1" onChange={jest.fn()} />);

    await waitFor(() => expect(mocked).toHaveBeenCalled());
    screen.getByTestId('chat-scope-filters').click();
    expect(await screen.findByTestId('chat-scope-panel')).toBeTruthy();
    screen.getByLabelText('Segment filter').click();
    expect(await screen.findByText('@Night shift')).toBeTruthy();
    expect(screen.getByText('@Arrival')).toBeTruthy();
    expect(screen.queryByText('@18-34')).toBeNull();
    screen.getByLabelText('Concept filter').click();
    expect(await screen.findByText('#Queue length')).toBeTruthy();
  });

  it('lists interview labels when chat-scope does not return available lists', async () => {
    mocked.mockImplementation((path: string) => {
      if (String(path).includes('/chat-scope')) {
        return Promise.resolve({ scope: { segments: [], concepts: [] } });
      }
      return Promise.resolve({
        themes: ['Queue length'],
        interviews: [
          {
            id: 'iv-1',
            speakers: [{ role: 'participant', segments: { Shift: 'Night shift' } }],
            codes: [{ section_label: 'Arrival', code: 'Queue length' }],
          },
        ],
      });
    });

    render(<ChatScopePicker projectId="proj-1" onChange={jest.fn()} />);

    await waitFor(() => expect(mocked).toHaveBeenCalledWith('/api/projects/proj-1/interviews'));
    screen.getByTestId('chat-scope-filters').click();
    expect(await screen.findByTestId('chat-scope-panel')).toBeTruthy();
    screen.getByLabelText('Segment filter').click();
    expect(await screen.findByText('@Night shift')).toBeTruthy();
    expect(screen.getByText('@Arrival')).toBeTruthy();
    screen.getByLabelText('Concept filter').click();
    expect(await screen.findByText('#Queue length')).toBeTruthy();
  });
});
