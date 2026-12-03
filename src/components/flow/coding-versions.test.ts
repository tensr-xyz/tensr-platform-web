import { isCodingVersion } from './coding-versions';

describe('isCodingVersion', () => {
  it.each(['open_end_coding', 'sentiment_coding', 'text_classification', 'first_theme'])(
    'counts %s as a coding version',
    producingOperation => {
      expect(isCodingVersion({ producingOperation })).toBe(true);
    }
  );
  it.each(['merge_small_categories', 'weights', ''])('does not count %j', producingOperation => {
    expect(isCodingVersion({ producing_operation: producingOperation })).toBe(false);
  });
});
