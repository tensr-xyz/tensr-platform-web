/**
 * @jest-environment jsdom
 */
import { formatApiErrorMessage, ApiRequestError } from '@/lib/api-error';

describe('AgencyDialog error display (TEN-182 C1)', () => {
  it.each([
    [
      'calibration miss JSON',
      new ApiRequestError(
        400,
        JSON.stringify({
          detail:
            'No calibration factor for category 3.0. Supply calibration for every observed category, or list it in exclude_as_missing.',
        })
      ),
      /calibration factor|Say how much|answer/i,
    ],
    [
      'plain detail string',
      new ApiRequestError(400, JSON.stringify({ detail: 'Say how much “Might” counts.' })),
      'Say how much “Might” counts.',
    ],
    [
      'share of wallet refusal',
      new ApiRequestError(
        400,
        JSON.stringify({
          detail: 'share_of_wallet needs a count or an amount for each brand. Not a volume: Area.',
        })
      ),
      /Not a volume: Area/,
    ],
  ])('shows a plain line for %s, never raw API Error JSON', (_name, err, expected) => {
    const shown = formatApiErrorMessage(err);
    expect(shown).toMatch(expected);
    expect(shown).not.toMatch(/^API Error:/);
    expect(shown).not.toContain('{"detail"');
  });
});
