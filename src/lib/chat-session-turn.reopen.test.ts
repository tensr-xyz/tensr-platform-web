import { EMPTY_TURN_ANSWER, threadProseText } from '@/components/flow/chat-output';
import { RUN_TOOK_TOO_LONG_ANSWER } from './stream-agent-loop';
import { restoredChatAnswer, turnEndedWithoutAnswer } from './chat-session-turn';

const table = (line: string) => [{ procedure: 'banner_table', summary: { line } }];

describe('TEN-277: reopening a chat shows the lead, not a stored placeholder', () => {
  it.each([
    ['The results are ready.', 'Among 4,000 weighted respondents, Alpha reaches 41% (index 120).'],
    [
      'The reply did not finish. Ask again.',
      'Younger readers over-index on Beta (63%, index 210).',
    ],
    [
      'This turn is still running. Nothing has been reported yet.',
      'Gamma leads in every market, from 22% to 58%.',
    ],
    ['The results are ready', 'Delta reaches 12% of the weighted sample.'],
  ])('a stored "%s" gives way to the lead of the table', (stored, line) => {
    expect(restoredChatAnswer({ user: 'Reach', answer: stored, tool_results: table(line) })).toBe(
      line
    );
  });

  it.each([
    'Alpha reaches 41%, ahead of Beta at 22%.',
    'Nobody read Gamma, so its reach is 0%.',
    'The results are ready for the north only; the south has too few people to report on, and the base sizes are in the footnote below the table.',
  ])('a written reply "%s" is kept', reply => {
    expect(
      restoredChatAnswer({
        user: 'Reach',
        answer: reply,
        tool_results: table('Something else is 5%.'),
      })
    ).toBe(reply);
  });

  it('a placeholder with no table behind it stays what it was', () => {
    expect(restoredChatAnswer({ user: 'Reach', answer: 'The results are ready.' })).toBe(
      'The results are ready.'
    );
  });
});

describe('TEN-277: a turn that ended with nothing to follow up offers no next steps', () => {
  it.each([
    { status: 'ok', answer_markdown: EMPTY_TURN_ANSWER },
    { status: 'ok', answer_markdown: '' },
    { status: 'continuing', answer_markdown: 'This turn is still running.' },
    { status: 'error', answer_markdown: 'Something broke.' },
    {
      status: 'ok',
      answer_markdown: 'That did not produce a usable answer from the steps that ran.',
    },
    { status: 'llm_unavailable', answer_markdown: 'The model call failed.' },
    // Exhaustion / timeout plain copy (varied wordings) with no table: never offer next steps.
    { status: 'ok', answer_markdown: RUN_TOOK_TOO_LONG_ANSWER },
    {
      status: 'ok',
      answer_markdown: 'That table took too long to build and was stopped. Try it again.',
    },
    {
      status: 'ok',
      answer_markdown:
        'This took much longer than it should and did not produce a table. Narrow the questions.',
    },
    {
      status: 'ok',
      answer_markdown:
        'I ran the steps for that ask but nothing finished I can show. Related questions I found: CBC task 2 option 3: pack size. Name the columns to use, or say what to try next.',
    },
  ])('$status with "$answer_markdown" and no table', turn => {
    expect(turnEndedWithoutAnswer(turn)).toBe(true);
  });

  it.each([
    {
      status: 'ok',
      answer_markdown: 'Alpha leads at 41%.',
      tool_results: table('Alpha leads at 41%.'),
    },
    { status: 'ok', answer_markdown: EMPTY_TURN_ANSWER, tool_results: table('Beta leads at 30%.') },
    { status: 'ok', answer_markdown: 'Stratified sampling weights each group by its share.' },
  ])('a turn with a table or a real reply still offers them', turn => {
    expect(turnEndedWithoutAnswer(turn)).toBe(false);
  });
});

describe('TEN-277: a "did not finish" stub never sits beside a run that is still building', () => {
  it.each([
    { raw: EMPTY_TURN_ANSWER, landed: false, building: true, shown: '' },
    {
      raw: 'This turn is still running. Nothing has been reported yet.',
      landed: false,
      building: true,
      shown: '',
    },
    { raw: EMPTY_TURN_ANSWER, landed: true, building: false, shown: '' },
    { raw: EMPTY_TURN_ANSWER, landed: false, building: false, shown: EMPTY_TURN_ANSWER },
    { raw: '', landed: false, building: false, shown: '' },
    { raw: 'Alpha leads at 41%.', landed: false, building: true, shown: 'Alpha leads at 41%.' },
  ])('"$raw" landed=$landed building=$building', ({ raw, landed, building, shown }) => {
    expect(threadProseText(raw, { hasLandedOutput: landed, runStillBuilding: building })).toBe(
      shown
    );
  });
});
