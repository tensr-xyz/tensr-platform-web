/**
 * TEN-289: Find and replace must search Coffee question labels by default.
 * The satisfaction label is from coffee_tracker_demo.sav.
 */
import coffee from '@/lib/__fixtures__/survey-web-cluster/coffee-satisfaction-label.json';
import { DEFAULT_FIND_REPLACE_SCOPES, findReplacePreviewBody } from './find-replace';

describe('TEN-289 find and replace defaults', () => {
  it('searches question labels by default so Coffee satisfaction finds the recorded label', () => {
    expect(DEFAULT_FIND_REPLACE_SCOPES).toContain('variable_labels');
    expect(coffee.label).toBe('Why did you give that satisfaction score?');
    expect(coffee.label.toLowerCase()).toContain('satisfaction');
    const body = JSON.parse(
      findReplacePreviewBody({
        find: 'satisfaction',
        replace: '',
        scopes: DEFAULT_FIND_REPLACE_SCOPES,
        caseSensitive: false,
      })
    ) as { scopes: string[] };
    expect(body.scopes).toContain('variable_labels');
  });
});
