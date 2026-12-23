/**
 * TEN-242: reopening a stored unfinished reply on FT must not paint the stub
 * as a finished answer. The FT file is ft_sample.zsav.
 */
import { CONTINUING_TURN_ANSWER, EMPTY_TURN_ANSWER } from '@/components/flow/chat-output';
import { restoredChatAnswer } from './chat-session-turn';

const FT_FILE = 'ft_sample.zsav';

describe('TEN-242 reopen of a stored unfinished stub', () => {
  it('does not restore the unfinished stub as the reopened FT answer', () => {
    const shown = restoredChatAnswer({
      user: `Chart the share who read each title in the last 30 days among US C-suite executives on ${FT_FILE}`,
      answer: EMPTY_TURN_ANSWER,
      steps: [{ name: 'search_variables', message: 'Looking up variables' }],
      tool_results: [{ name: 'search_variables', procedure: 'search_variables' }],
    });
    expect(shown).not.toBe(EMPTY_TURN_ANSWER);
    expect(shown).toBe(CONTINUING_TURN_ANSWER);
  });
});
