import { ApiRequestError } from '@/lib/api-error';
import { runAgentLoop } from '@/lib/run-agent-loop';
import { streamAgentLoop } from '@/lib/stream-agent-loop';

jest.mock('@/lib/stream-agent-loop', () => ({
  streamAgentLoop: jest.fn(),
}));

const stream = streamAgentLoop as jest.Mock;

describe('TEN-277: a retry after the server opened the turn resumes it', () => {
  beforeEach(() => {
    stream.mockReset();
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it.each([
    { status: 502, ask: 'Reach of each title among senior managers' },
    { status: 503, ask: 'Rank the markets by how far the FT over-indexes' },
    { status: 504, ask: 'Compare two audiences across every market, weighted' },
  ])('after a $status the same ask is not sent again', async ({ status, ask }) => {
    stream
      .mockImplementationOnce(async (_params, handlers) => {
        handlers?.onSession?.('sess-open');
        throw new ApiRequestError(status, 'gateway');
      })
      .mockResolvedValueOnce({ status: 'ok', mode: 'agent', session_id: 'sess-open' });

    const pending = runAgentLoop({ message: ask, mode: 'agent', agentVersion: 'v2' });
    await jest.advanceTimersByTimeAsync(1000);
    await expect(pending).resolves.toMatchObject({ session_id: 'sess-open' });

    expect(stream).toHaveBeenCalledTimes(2);
    expect(stream.mock.calls[0][0].resume).toBeFalsy();
    expect(stream.mock.calls[1][0]).toMatchObject({ sessionId: 'sess-open', resume: true });
  });

  it('keeps resuming on every later attempt, not only the first retry', async () => {
    stream
      .mockImplementationOnce(async (_params, handlers) => {
        handlers?.onSession?.('sess-long');
        throw new ApiRequestError(504, 'gateway');
      })
      .mockRejectedValueOnce(new ApiRequestError(503, 'gateway'))
      .mockResolvedValueOnce({ status: 'ok', mode: 'agent', session_id: 'sess-long' });

    const pending = runAgentLoop({ message: 'Build the table', mode: 'agent', agentVersion: 'v2' });
    await jest.advanceTimersByTimeAsync(1000);
    await jest.advanceTimersByTimeAsync(2000);
    await expect(pending).resolves.toMatchObject({ session_id: 'sess-long' });

    expect(stream).toHaveBeenCalledTimes(3);
    expect(stream.mock.calls[1][0].resume).toBe(true);
    expect(stream.mock.calls[2][0].resume).toBe(true);
  });

  it('still sends the ask again when the server never opened the turn', async () => {
    stream
      .mockRejectedValueOnce(new ApiRequestError(503, 'starting'))
      .mockResolvedValueOnce({ status: 'ok', mode: 'agent' });

    const pending = runAgentLoop({
      message: 'Table of reach',
      mode: 'agent',
      agentVersion: 'v2',
      sessionId: 'sess-earlier-turn',
    });
    await jest.advanceTimersByTimeAsync(1000);
    await pending;

    expect(stream.mock.calls[1][0].resume).toBeFalsy();
    expect(stream.mock.calls[1][0].sessionId).toBe('sess-earlier-turn');
  });

  it('does not turn an older agent version into a resume', async () => {
    stream
      .mockImplementationOnce(async (_params, handlers) => {
        handlers?.onSession?.('sess-v1');
        throw new ApiRequestError(503, 'starting');
      })
      .mockResolvedValueOnce({ status: 'ok', mode: 'agent' });

    const pending = runAgentLoop({ message: 'Table of reach', mode: 'agent' });
    await jest.advanceTimersByTimeAsync(1000);
    await pending;

    expect(stream.mock.calls[1][0].resume).toBeFalsy();
  });
});
