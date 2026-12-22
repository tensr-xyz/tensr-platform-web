import { EMPTY_TURN_ANSWER } from '@/components/flow/chat-output';
import { restoredChatAnswer, savedChatTurn } from './chat-session-turn';

describe('savedChatTurn', () => {
  const older = { user: 'Compare the groups', answer: 'The first reply.' };

  it('returns the new saved answer for this question', () => {
    const saved = savedChatTurn(
      [
        older,
        {
          user: 'Compare the groups',
          answer: 'The later reply.',
          steps: [
            { name: 'model', message: 'Reading the request' },
            { name: 'code_open_text', message: 'Coding the open answers' },
          ],
        },
      ],
      'Compare the groups',
      'agent',
      1
    );

    expect(saved?.answer_markdown).toBe('The later reply.');
    expect(saved?.tool_trace).toEqual([
      { name: 'model', message: 'Reading the request' },
      { name: 'code_open_text', message: 'Coding the open answers' },
    ]);
  });

  it('waits while the new answer is not stored yet', () => {
    expect(savedChatTurn([older], 'Compare the groups', 'agent', 1)).toBeNull();
    expect(
      savedChatTurn(
        [older, { user: 'Compare the groups', answer: '' }],
        'Compare the groups',
        'agent',
        1
      )
    ).toBeNull();
  });

  it('does not reuse an answer from a different question', () => {
    expect(savedChatTurn([older], 'Show the weights', 'agent')).toBeNull();
  });

  it('restores awaiting_approval when the session still holds a plan', () => {
    const saved = savedChatTurn(
      [{ user: 'Recode profession into two groups', answer: '' }],
      'Recode profession into two groups',
      'agent',
      0,
      {
        status: 'awaiting_approval',
        pending_approvals: { batch: [{ procedure: 'recode' }], mac: 'sig' },
        answer_markdown: 'Waiting for approval:\nPlan\n1. recode',
      }
    );
    expect(saved?.status).toBe('awaiting_approval');
    expect(saved?.pending_approvals).toEqual({
      batch: [{ procedure: 'recode' }],
      mac: 'sig',
    });
    expect(saved?.answer_markdown).toContain('Waiting for approval');
  });
});

describe('restoredChatAnswer', () => {
  it('keeps a finished clarification reply', () => {
    expect(
      restoredChatAnswer({
        user: 'What share read it?',
        answer: 'Which definition should I use?',
        steps: [{ name: 'model', message: 'Reading the request' }],
      })
    ).toBe('Which definition should I use?');
  });

  it('salvages a lost reply from the result lead', () => {
    expect(
      restoredChatAnswer({
        user: 'Show the crosstab',
        answer: '',
        steps: [{ name: 'banner_table', message: 'Building the table' }],
        tool_results: [
          {
            summary: { line: 'Global Ledger reach is 39.4% among institutional investors.' },
          },
        ],
      })
    ).toContain('39.4%');
  });

  it('does not invent a finish message when there were no steps', () => {
    expect(restoredChatAnswer({ user: 'Hi', answer: '' })).toBe('');
  });

  it('does not restore an unfinished stub when steps ran and nothing else remains', () => {
    expect(
      restoredChatAnswer({
        user: 'Go ahead',
        answer: '',
        steps: [{ name: 'model', message: 'Reading the request' }],
      })
    ).toBe('This turn is still running. Nothing has been reported yet.');
  });
});

describe('TEN-277 mid-lookup saved turns', () => {
  it.each([
    {
      name: 'empty answer with Looking up variables',
      turn: {
        user: 'Reach among CFOs',
        answer: '',
        steps: [{ name: 'search_variables', message: 'Looking up variables' }],
      },
    },
    {
      name: 'did-not-finish after lookup',
      turn: {
        user: 'Index for Beta among buyers',
        answer: EMPTY_TURN_ANSWER,
        steps: [{ name: 'search_variables', message: 'Looking up variables' }],
        tool_results: [{ name: 'search_variables', procedure: 'search_variables' }],
      },
    },
    {
      name: 'continuing stub with no table',
      turn: {
        user: 'Share who read Gamma',
        answer: 'This turn is still running. Nothing has been reported yet.',
        steps: [{ name: 'model', message: 'Reading the request' }],
      },
    },
  ])('$name is not treated as a finished answer', ({ turn }) => {
    expect(savedChatTurn([turn], turn.user!, 'agent', 0, { session_id: 'sess-mid' })).toBeNull();
  });

  it('resumes a stored unfinished answer when it somehow still matches', () => {
    // If a finished-analysis gate is bypassed, still return continuing not ok+EMPTY.
    const saved = savedChatTurn(
      [
        {
          user: 'Reach among CFOs',
          answer: EMPTY_TURN_ANSWER,
          tool_results: [
            {
              name: 'banner_table',
              procedure: 'banner_table',
              summary: { line: '' },
            } as never,
          ],
        },
      ],
      'Reach among CFOs',
      'agent',
      0,
      { session_id: 'sess-mid-2' }
    );
    // Empty summary line is not finished analysis — either null or continuing.
    if (saved) {
      expect(saved.status).toBe('continuing');
      expect(saved.answer_markdown.toLowerCase()).not.toContain('did not finish');
      expect(saved.session_id).toBe('sess-mid-2');
    }
  });
});
