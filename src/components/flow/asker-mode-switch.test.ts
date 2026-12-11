import {
  clarificationOffersAskerModeSwitch,
  offersAskerModeSwitch,
} from '@/components/flow/asker-mode-switch';
import { guardUserText } from '@/components/flow/chat-output';

describe('TEN-205 C3 asker mode-switch detection', () => {
  it.each([
    'Switch to Plan mode and create the recode',
    'Switch to Agent mode and create the recode',
    'Switch to Plan/Agent mode and create the recode',
    'Would you like me to proceed in Plan mode or Agent mode?',
    'Switch the chat to Agent mode',
  ])('detects mode-switch wording: %s', text => {
    expect(offersAskerModeSwitch(text)).toBe(true);
  });

  it('hides the clarification group when any chip is a mode switch', () => {
    expect(
      clarificationOffersAskerModeSwitch([
        'Switch to Plan/Agent mode and create the recode',
        'Keep asking',
      ])
    ).toBe(true);
    expect(clarificationOffersAskerModeSwitch(['Senior decision makers', 'Investors'])).toBe(false);
  });

  it.each([
    'Corrected sentence: Switch the chat to Agent mode and create the recode.',
    'Reach is 40%. Corrected sentence: use Agent mode.',
    'CORRECTION: earlier figure was wrong.',
  ])('strips corrected-sentence / correction leaks from asker-visible text (%s)', text => {
    const cleaned = guardUserText(text);
    expect(cleaned.toLowerCase()).not.toContain('corrected sentence');
    expect(cleaned.toLowerCase()).not.toContain('correction:');
  });
});
