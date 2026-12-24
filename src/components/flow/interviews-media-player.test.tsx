/**
 * @jest-environment jsdom
 */
import { render, screen, waitFor } from '@testing-library/react';
import { InterviewsMediaPlayer, interviewClockSeconds } from './interviews-media-player';

const flowFetch = jest.fn();

jest.mock('@/lib/flow-api', () => ({
  flowFetch: (...args: unknown[]) => flowFetch(...args),
}));

describe('InterviewsMediaPlayer', () => {
  beforeEach(() => {
    flowFetch.mockReset();
    URL.createObjectURL = jest.fn(() => 'blob:interview');
    URL.revokeObjectURL = jest.fn();
  });

  it('reads transcript clocks', () => {
    expect(interviewClockSeconds('00:01:05')).toBe(65);
    expect(interviewClockSeconds('1:05')).toBe(65);
  });

  it('says No recording when the interview has no media', () => {
    render(<InterviewsMediaPlayer projectId="proj" interviewId="iv-text" hasMedia={false} />);
    expect(screen.getByTestId('interviews-player')).toHaveTextContent('No recording');
    expect(flowFetch).not.toHaveBeenCalled();
  });

  it('loads the stored recording', async () => {
    flowFetch.mockResolvedValue({
      ok: true,
      blob: async () => new Blob(['RIFF'], { type: 'audio/wav' }),
    });
    render(<InterviewsMediaPlayer projectId="proj" interviewId="iv-wav" hasMedia />);
    await waitFor(() => {
      expect(screen.getByTestId('interviews-player').tagName).toBe('AUDIO');
    });
    expect(flowFetch).toHaveBeenCalledWith('/api/projects/proj/interviews/iv-wav/media');
  });

  it('plays a signed recording url', async () => {
    flowFetch.mockResolvedValue({
      ok: true,
      headers: { get: (name: string) => (name === 'content-type' ? 'application/json' : '') },
      json: async () => ({
        url: 'https://media.example/session.wav',
        content_type: 'audio/wav',
      }),
    });
    render(<InterviewsMediaPlayer projectId="proj" interviewId="iv-wav" hasMedia />);
    await waitFor(() => {
      const player = screen.getByTestId('interviews-player');
      expect(player.tagName).toBe('AUDIO');
      expect(player).toHaveAttribute('src', 'https://media.example/session.wav');
    });
  });
});
