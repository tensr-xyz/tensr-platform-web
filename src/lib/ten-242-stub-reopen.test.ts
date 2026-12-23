/**
 * TEN-242: reopening an FT chat whose stored reply is the unfinished stub.
 * The ask and the stub are the 23 Nov reload fail. The file is ft_sample.zsav.
 * A finished FT finding from the 23 Dec reopen fixture must still come back.
 */
import ftStub from '@/lib/__fixtures__/ten-242/ft-unfinished-stub.json';
import ftReopen from '@/lib/__fixtures__/dec23/ft-reopen.json';
import { CONTINUING_TURN_ANSWER, EMPTY_TURN_ANSWER } from '@/components/flow/chat-output';
import { restoredChatAnswer } from '@/lib/chat-session-turn';

describe('TEN-242 reopen of a stored unfinished FT stub', () => {
  it('does not restore the unfinished stub as the reopened FT answer', () => {
    expect(ftStub.file).toBe('ft_sample.zsav');
    expect(ftStub.answer).toBe(EMPTY_TURN_ANSWER);
    const shown = restoredChatAnswer({
      user: ftStub.user,
      answer: ftStub.answer,
      steps: ftStub.steps,
      tool_results: ftStub.tool_results,
    });
    expect(shown).not.toBe(EMPTY_TURN_ANSWER);
    expect(shown).toBe(CONTINUING_TURN_ANSWER);
  });

  it('still restores the finished FT finding from the 23 Dec reopen fixture', () => {
    const shown = restoredChatAnswer({
      user: 'What share of Singapore C-suite read the Financial Times?',
      answer: ftReopen.finding,
      tool_results: [
        {
          name: 'banner_table',
          procedure: 'banner_table',
          summary: { line: ftReopen.fallback_line },
        },
      ],
    });
    expect(shown).toContain('Financial Times reaches');
    expect(shown).not.toBe(EMPTY_TURN_ANSWER);
    expect(shown).not.toBe(CONTINUING_TURN_ANSWER);
  });
});
