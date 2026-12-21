import { answerIsAskerWriteRefusal, answerIsNotInData } from './asker-answer';

describe('asker answer not-in-data helpers', () => {
  it('recognises both Not in this data and That is not in this data', () => {
    expect(answerIsNotInData('Not in this data. Ask about investor type.')).toBe(true);
    expect(
      answerIsNotInData('That is not in this data. Available questions: Region, Investor type.')
    ).toBe(true);
    expect(answerIsNotInData('Northwind Post reaches 41%.')).toBe(false);
  });

  it.each([
    'Can ask lets you ask questions. You cannot change the data, the weights, the audiences, the recipes, or the report. Ask the owner.',
    'Can ask lets you ask questions. You cannot change the data. Ask the owner.',
  ])('recognises a Can ask write refusal (%#)', text => {
    expect(answerIsAskerWriteRefusal(text)).toBe(true);
  });

  it('does not treat a normal answer as a write refusal', () => {
    expect(answerIsAskerWriteRefusal('Reach is 37.1% among senior buyers.')).toBe(false);
    expect(answerIsAskerWriteRefusal('')).toBe(false);
  });
});
