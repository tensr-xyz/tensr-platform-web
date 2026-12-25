/** TEN-192 C6: a filter that waits for approval shows the Approve button. */

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AgentThread } from './agent-thread';
import { runAgentLoop } from '@/lib/run-agent-loop';
import { flowJson } from '@/lib/flow-api';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(() => Promise.resolve({ sessions: [] })),
}));

jest.mock('@/lib/run-agent-loop', () => ({
  runAgentLoop: jest.fn(),
  AGENT_LOOP_RETRYING_MESSAGE: 'Tensr is restarting, retrying…',
  AGENT_LOOP_UNREACHABLE_MESSAGE: "Couldn't reach Tensr, try again",
}));

const send = runAgentLoop as jest.Mock;

function wrap(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

it('shows Approve when Filter to United States waits for approval', async () => {
  send.mockReset();
  (flowJson as jest.Mock).mockImplementation(() => Promise.resolve({ sessions: [] }));
  send.mockResolvedValue({
    status: 'awaiting_approval',
    mode: 'agent',
    session_id: 's-filter',
    answer_markdown:
      'Waiting for approval:\nPlan\n1. filter (Country of residence, =, United States)',
    pending_approvals: {
      mac: 'abc',
      batch: [
        {
          id: 'f1',
          procedure: 'filter',
          plain: 'filter (Country of residence, =, United States)',
        },
      ],
    },
    tool_results: [],
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <AgentThread
        projectId="project"
        datasetId="file"
        columnNames={['market']}
        columnLabels={[{ name: 'market', label: 'Country of residence' }]}
        placeholder="Ask…"
        projectHref="/flow/p/project"
      />
    </QueryClientProvider>
  );
  const box = await screen.findByPlaceholderText('Ask…');
  fireEvent.change(box, {
    target: {
      value: "Filter to United States. Among C-suite executives, what is each title's reach?",
    },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
  await waitFor(() => expect(send).toHaveBeenCalled());
  expect(await screen.findByRole('button', { name: 'Approve' })).toBeTruthy();
});
