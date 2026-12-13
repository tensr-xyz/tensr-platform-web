import { plainServerFailure, readableApiError, saveFailureMessage } from './flow-api';

describe('readableApiError', () => {
  it('turns a 500 Internal server error into a plain sentence', () => {
    expect(
      readableApiError('{"detail":"Internal server error"}', 'Internal Server Error', 500)
    ).toBe('Tensr could not load this right now. Try again in a moment.');
    expect(plainServerFailure(503, 'Internal server error')).toBe(
      'Tensr could not load this right now. Try again in a moment.'
    );
  });

  it('keeps a specific 4xx detail', () => {
    expect(readableApiError('{"detail":"Project not found"}', 'Not Found', 404)).toBe(
      'Project not found'
    );
  });

  it('surfaces Model call failed from a dict detail on 502', () => {
    expect(
      readableApiError(
        JSON.stringify({
          detail: {
            message: 'Model call failed: RuntimeError: ANTHROPIC_API_KEY is not set',
            model_call: { status: 'error' },
          },
        }),
        'Bad Gateway',
        502
      )
    ).toBe('Model call failed: RuntimeError: ANTHROPIC_API_KEY is not set');
  });
});

describe('saveFailureMessage', () => {
  const fallback = 'Those changes were not saved, so nothing changed. Try again in a moment.';
  const failed = (message: string, status?: number) =>
    Object.assign(new Error(message), status === undefined ? {} : { status });

  it.each([
    ['a 500', failed('Tensr could not load this right now. Try again in a moment.', 500)],
    ['a 504', failed('Gateway timeout', 504)],
    ['the generic sentence with no status', failed(plainServerFailure(500, ''))],
    ['something that was not an error', 'boom'],
  ])('says what was not saved after %s', (_name, err) => {
    expect(saveFailureMessage(err, fallback)).toBe(fallback);
  });

  it.each([
    ['No label or missing changes to apply.', 400],
    ['Column not found', 404],
    ['Dataset not accessible in active organization', 403],
  ])('keeps a specific message: %s', (message, status) => {
    expect(saveFailureMessage(failed(message, status), fallback)).toBe(message);
  });
});
