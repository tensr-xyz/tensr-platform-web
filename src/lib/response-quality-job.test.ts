import { plainResponseQualityError } from '@/lib/dataset-data-ops';

describe('response quality errors', () => {
  it('replaces the gateway JSON with a plain retry sentence', () => {
    expect(plainResponseQualityError('{"message":"Internal Server Error"}')).toBe(
      'Response quality could not finish. Try again.'
    );
    expect(plainResponseQualityError('Internal Server Error')).toBe(
      'Response quality could not finish. Try again.'
    );
  });

  it('keeps a plain job failure', () => {
    expect(plainResponseQualityError('The job stopped before it finished.')).toBe(
      'The job stopped before it finished.'
    );
  });
});
