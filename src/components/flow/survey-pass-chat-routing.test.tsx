/**
 * TEN-130 C5: typed overall-read asks open the survey-pass setup card (Paper 11b),
 * the same entry point as the "Analyse this survey" starter — not headline_findings.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useCallback, useState } from 'react';
import { SurveyAnalysisChat } from './survey-analysis';
import { surveyPassAskFromChat } from '@/lib/survey-pass';

jest.mock('@/lib/flow-api', () => ({ flowJson: jest.fn() }));
jest.mock('@/stores/tabs-store', () => ({ useTabsStore: () => ({ tabs: [], activeTabId: '' }) }));

import { flowJson } from '@/lib/flow-api';

const mockedFlowJson = flowJson as jest.MockedFunction<typeof flowJson>;

const proposal = {
  n_rows: 800,
  answers: { about: '' },
  selected: { questions: ['Awareness'], groups: ['Region'] },
  options: {
    questions: [{ column: 'aw', label: 'Awareness' }],
    groups: [{ column: 'reg', label: 'Region' }],
    open_ends: [],
  },
  include: { data_quality: true, open_end_coding: true, key_findings: true, deck: false },
  steps: [{ procedure: 'run_data_quality_scan' }, { procedure: 'banner_table' }],
};

/** Mirrors ChatScreen's routeSend → surveyAsk gate without mounting the whole Flow app. */
function ChatSurveyPassGate({ datasetId }: { datasetId: string }) {
  const [draft, setDraft] = useState('');
  const [surveyAsk, setSurveyAsk] = useState<string | null>(null);
  const [agentGot, setAgentGot] = useState<string | null>(null);

  const send = useCallback(
    (text?: string) => {
      const message = (text ?? draft).trim();
      const ask = surveyPassAskFromChat(message, datasetId);
      if (ask) {
        setSurveyAsk(ask);
        setDraft('');
        return;
      }
      setAgentGot(message);
    },
    [datasetId, draft]
  );

  if (surveyAsk) {
    return (
      <SurveyAnalysisChat
        datasetId={datasetId}
        fileName="coffee.sav"
        ask={surveyAsk}
        onAsk={() => setSurveyAsk(null)}
      />
    );
  }

  return (
    <div>
      <label htmlFor="chat-draft">Ask</label>
      <input id="chat-draft" value={draft} onChange={e => setDraft(e.target.value)} />
      <button type="button" onClick={() => send()}>
        Send
      </button>
      {agentGot ? <div data-testid="agent-ran">{agentGot}</div> : null}
    </div>
  );
}

describe('TEN-130 C5 chat entry → survey-pass setup card', () => {
  beforeEach(() => {
    mockedFlowJson.mockReset();
    mockedFlowJson.mockImplementation(async (path: string) => {
      if (String(path).endsWith('/survey-pass')) return proposal as never;
      throw new Error(`unexpected ${path}`);
    });
  });

  it.each([
    "What's the overall story in this survey? Give me the big picture.",
    'Paint me the big picture of this survey',
    "What's the big picture story of this survey?",
    'What does this survey say overall?',
    'Walk me through the big themes in the study',
  ])('opens the setup card for overall-read wording: %s', async ask => {
    render(<ChatSurveyPassGate datasetId="ds-coffee" />);
    fireEvent.change(screen.getByLabelText('Ask'), { target: { value: ask } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));

    expect(await screen.findByLabelText('Analyse this survey')).toBeTruthy();
    expect(screen.getByText(ask)).toBeTruthy();
    expect(await screen.findByText(/What is the study about/)).toBeTruthy();
    expect(screen.getByText(/Which questions matter most/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Run analysis' })).toBeTruthy();
    expect(screen.queryByTestId('agent-ran')).toBeNull();
  });

  it.each([
    'Give me the headline findings',
    'Chart awareness by region',
    'How many people completed the survey?',
  ])('still sends non-overall asks to the agent: %s', async ask => {
    render(<ChatSurveyPassGate datasetId="ds-coffee" />);
    fireEvent.change(screen.getByLabelText('Ask'), { target: { value: ask } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));

    await waitFor(() => expect(screen.getByTestId('agent-ran').textContent).toBe(ask));
    expect(screen.queryByLabelText('Analyse this survey')).toBeNull();
  });
});
