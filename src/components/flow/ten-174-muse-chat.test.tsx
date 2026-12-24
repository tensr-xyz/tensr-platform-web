/**
 * TEN-174 QA 21 Dec Muse: recipe hints wrap, Plan explains itself, survey
 * open ends do not get a generic Verify chip or an empty #Concept filter,
 * and next steps stay in the chat scroll instead of covering the reply.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { readFileSync } from 'fs';
import type { ReactElement } from 'react';

import { AgentThread } from './agent-thread';
import { ChatScopePicker } from './chat-scope-picker';
import { ComposerRecipeMenu } from './composer-recipe-menu';
import { FlowComposer } from './chat-composer';
import { QualSuggestedPrompts } from './qual-suggested-prompts';
import { flowJson } from '@/lib/flow-api';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(() => Promise.resolve({ sessions: [] })),
}));

jest.mock('@/lib/run-agent-loop', () => ({
  runAgentLoop: jest.fn(),
  AGENT_LOOP_RETRYING_MESSAGE: 'Tensr is restarting, retrying…',
  AGENT_LOOP_UNREACHABLE_MESSAGE: "Couldn't reach Tensr, try again",
}));

function renderThread(ui: ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

const css = readFileSync('src/app/flow/flow.css', 'utf8');

function cssBlock(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return css.match(new RegExp(`${escaped}\\s*\\{[\\s\\S]*?\\n\\}`))?.[0] || '';
}

describe('TEN-174 Muse chat controls', () => {
  it('lets a long recipe description wrap inside the picker', () => {
    render(
      <ComposerRecipeMenu
        recipes={[
          {
            id: 'nps',
            name: 'Net Promoter Score',
            hint: 'Net Promoter Score (NPS) asks, or any 0 to 10 recommend question.',
          },
        ]}
        selectedId={null}
        onChange={jest.fn()}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Choose a recipe for this message' }));
    expect(
      screen.getByText('Net Promoter Score (NPS) asks, or any 0 to 10 recommend question.')
    ).toBeTruthy();
    expect(cssBlock('.chat-model-list button')).toMatch(/white-space:\s*normal/);
    expect(cssBlock('.chat-recipe-option small')).toMatch(/white-space:\s*normal/);
    expect(cssBlock('.chat-model-menu')).toMatch(/overflow:\s*auto/);
    expect(cssBlock('.chat-model-menu')).toMatch(/max-height:/);
  });

  it.each([
    ['ask', 'Read-only answers. No edits or analyses run.'],
    ['plan', 'Propose a pipeline. Approve before anything runs.'],
    ['agent', 'Runs when the ask is clear. Asks when it is not.'],
  ] as const)('explains %s beside the mode switch', (mode, hint) => {
    render(
      <FlowComposer
        value=""
        onChange={jest.fn()}
        onSend={jest.fn()}
        placeholder="Ask about your data"
        mode={mode}
        onMode={jest.fn()}
        columns={[]}
        attachments={[]}
        onAttach={jest.fn()}
        onRemoveAttachment={jest.fn()}
        layout="thread"
      />
    );
    expect(screen.getByTestId('chat-mode-hint')).toHaveTextContent(hint);
  });

  it('hides the concept filter when the project has no concepts', async () => {
    (flowJson as jest.Mock).mockResolvedValue({
      scope: { segments: [], concepts: [] },
      available_segments: ['North'],
      available_concepts: [],
    });
    render(<ChatScopePicker projectId="proj-1" onChange={jest.fn()} />);
    await waitFor(() => expect(flowJson).toHaveBeenCalled());
    fireEvent.click(screen.getByTestId('chat-scope-filters'));
    expect(await screen.findByLabelText('Segment filter')).toBeTruthy();
    expect(screen.queryByLabelText('Concept filter')).toBeNull();
    expect(screen.queryByText('# Concept')).toBeNull();
  });

  it('does not offer the generic switching Verify chip without interview prompt groups', () => {
    render(<QualSuggestedPrompts />);
    const verify = screen.queryByRole('tab', { name: 'Verify' });
    if (verify) fireEvent.click(verify);
    expect(screen.queryByText('Verify the claim that most people want switching.')).toBeNull();
    expect(screen.queryByTestId('qual-suggested-prompts')).toBeNull();
  });

  it('keeps a survey open end free of the interview Verify chip and empty concept filter', async () => {
    (flowJson as jest.Mock).mockImplementation((path: string) => {
      const url = String(path);
      if (url.includes('/interviews') && !url.includes('chat-scope')) {
        return Promise.resolve({ interviews: [] });
      }
      if (url.includes('/metadata')) {
        return Promise.resolve({
          columns: [
            { name: 'region', type: 'string', measure: 'nominal', n_unique: 4, n_rows: 80 },
            { name: 'why_score', type: 'string', n_unique: 40, n_rows: 80 },
          ],
        });
      }
      if (url.includes('/chat-scope')) {
        return Promise.resolve({
          scope: { segments: [], concepts: [] },
          available_segments: [],
          available_concepts: [],
        });
      }
      return Promise.resolve({ sessions: [] });
    });
    renderThread(
      <AgentThread
        projectId="project"
        datasetId="file"
        columnNames={['why_score']}
        columnLabels={[{ name: 'why_score', label: 'Why that score?' }]}
        placeholder="Ask…"
        projectHref="/flow/p/project"
      />
    );
    await waitFor(() =>
      expect(
        (flowJson as jest.Mock).mock.calls.some(call => String(call[0]).includes('/metadata'))
      ).toBe(true)
    );
    await waitFor(() =>
      expect(
        (flowJson as jest.Mock).mock.calls.some(
          call => String(call[0]).includes('/interviews') && !String(call[0]).includes('chat-scope')
        )
      ).toBe(true)
    );
    await new Promise(resolve => setTimeout(resolve, 50));
    const verify = screen.queryByRole('tab', { name: 'Verify' });
    if (verify) fireEvent.click(verify);
    expect(screen.queryByText('Verify the claim that most people want switching.')).toBeNull();
    expect(screen.queryByTestId('qual-suggested-prompts')).toBeNull();
    const filters = screen.queryByTestId('chat-scope-filters');
    if (filters) fireEvent.click(filters);
    expect(screen.queryByLabelText('Concept filter')).toBeNull();
    expect(screen.queryByText('# Concept')).toBeNull();
  });

  it('keeps next steps inside the scrolling thread so they cannot cover the reply', () => {
    const scroll = css.match(/\.chat-scroll \{[\s\S]*?\n\}/g) || [];
    expect(scroll.some(block => /min-height:\s*0/.test(block))).toBe(true);
    expect(cssBlock('.chat-next-step')).toMatch(/white-space:\s*normal/);
    expect(cssBlock('.chat-next-steps')).not.toMatch(/position:\s*(absolute|fixed|sticky)/);
  });
});
