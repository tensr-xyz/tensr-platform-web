import { passageCodes } from './interviews-screen';

describe('interviews', () => {
  it('lists the codes stored on a passage', () => {
    expect(
      passageCodes(
        [
          { passage_id: 'a', code: 'Price' },
          { passage_id: 'b', code: 'Trust' },
          { passage_id: 'a', code: '' },
        ],
        'a'
      )
    ).toEqual(['Price']);
  });

  it('keeps multi-code passages as separate labels for the same passage', () => {
    expect(
      passageCodes(
        [
          { passage_id: 'p1', code: 'Value / price' },
          { passage_id: 'p1', code: 'Trust / freshness' },
          { passage_id: 'p2', code: 'Speed / queue' },
        ],
        'p1'
      )
    ).toEqual(['Value / price', 'Trust / freshness']);
  });
});
