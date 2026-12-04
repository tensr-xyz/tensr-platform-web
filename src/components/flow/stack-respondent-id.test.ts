import { compareWaves, stackMappings, type WaveColumn } from './stack-waves';
import { looksLikeRespondentId, respondentIdPair } from './stack-respondent-id';

const cols = (...names: string[]): WaveColumn[] => names.map(name => ({ name }));

describe('looksLikeRespondentId', () => {
  it.each([
    'id',
    'ID',
    'resp_no',
    'RespondentID',
    'participant_id',
    'Case Number',
    'user-id',
    'serial',
  ])('reads %s as an ID', name => {
    expect(looksLikeRespondentId(name)).toBe(true);
  });

  it.each(['q1', 'age', 'region_id_code', 'identity', 'idx', 'weight', ''])(
    'does not read %s as an ID',
    name => {
      expect(looksLikeRespondentId(name)).toBe(false);
    }
  );
});

describe('respondentIdPair', () => {
  const pair = (left: WaveColumn[], right: WaveColumn[], fileCount = 2) =>
    respondentIdPair(compareWaves(left, right, 'A', 'B'), fileCount, 'A', 'B');

  it.each([
    [cols('id', 'q1', 'q2'), cols('resp_no', 'q1', 'q2'), 'id', '\tresp_no'],
    [
      cols('RespondentID', 'age'),
      cols('participant_id', 'age'),
      'RespondentID',
      '\tparticipant_id',
    ],
    [cols('q1', 'case_no', 'weight'), cols('q1', 'weight', 'ID'), 'case_no', '\tID'],
  ])('maps the second file ID onto the first file ID (%#)', (left, right, target, rowId) => {
    const found = pair(left, right);
    expect(found?.target).toBe(target);
    expect(found?.rowId).toBe(rowId);
    expect(found?.reason).toContain('respondent ID');
  });

  it('feeds stackMappings so the second ID stacks into the first', () => {
    const rows = compareWaves(cols('id', 'q1'), cols('resp_no', 'q1'), 'A', 'B');
    const found = respondentIdPair(rows, 2, 'A', 'B');
    const mappings = stackMappings(rows, {
      [found!.rowId]: { decision: 'override', target: found!.target },
    });
    expect(mappings.find(item => item.source_column === 'resp_no')?.target_column).toBe('id');
  });

  it('never guesses with two candidates, one side only, no ID, or more than two files', () => {
    expect(pair(cols('id', 'case_no', 'q1'), cols('resp_no', 'q1'))).toBeNull();
    expect(pair(cols('id', 'q1'), cols('q1', 'q2'))).toBeNull();
    expect(pair(cols('q1', 'a'), cols('q1', 'b'))).toBeNull();
    expect(pair(cols('id', 'q1'), cols('resp_no', 'q1'), 3)).toBeNull();
  });

  it('leaves an ID with the same name in both files alone', () => {
    expect(pair(cols('id', 'q1'), cols('id', 'q1'))).toBeNull();
  });
});
