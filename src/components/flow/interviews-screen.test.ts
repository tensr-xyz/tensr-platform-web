import { interviewListLabel, passageCodes } from './interviews-screen';
import { isMediaFilename, isTranscriptFilename } from './interviews-transcribe';

describe('interviews', () => {
  it('prefers pseudonym display labels over filenames', () => {
    expect(
      interviewListLabel({
        id: '1',
        filename: 'p01_alex_depth.txt',
        display_label: 'P01',
        pseudonym: 'P01',
      })
    ).toBe('P01');
    expect(interviewListLabel({ id: '2', filename: 'raw.txt' })).toBe('raw.txt');
    expect(interviewListLabel({ id: '3', pseudonym: 'P07' })).toBe('P07');
  });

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

  it('accepts audio and video uploads for transcription (C5)', () => {
    expect(isMediaFilename('pair_session.mp4')).toBe(true);
    expect(isTranscriptFilename('p11_amelie_fr.docx')).toBe(true);
  });
});
