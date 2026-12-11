/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  TranscribeOptionsDialog,
  defaultTranscriptionOptionsPayload,
  formatDurationLabel,
} from './interviews-transcribe-options';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(),
}));

import { flowJson } from '@/lib/flow-api';

const mockedFlowJson = flowJson as jest.MockedFunction<typeof flowJson>;

describe('TEN-302 C27 transcribe options dialog (J12)', () => {
  beforeEach(() => {
    mockedFlowJson.mockReset();
    mockedFlowJson.mockImplementation(async (path: string, init?: RequestInit) => {
      if (
        String(path).includes('transcription-options') &&
        (!init || !init.method || init.method === 'GET')
      ) {
        return {
          ...defaultTranscriptionOptionsPayload(),
          options: {
            language: 'auto',
            expected_speakers: 2,
            keyterms: ['AcmeGrid'],
          },
        };
      }
      return defaultTranscriptionOptionsPayload();
    });
  });

  it('shows EU region before Continue on open', async () => {
    render(
      <TranscribeOptionsDialog
        open
        onOpenChange={() => undefined}
        projectId="proj-1"
        fileCount={1}
        onConfirm={async () => undefined}
      />
    );
    await waitFor(() => {
      expect(screen.getByTestId('tx-options-region')).toHaveTextContent(/European Union/);
    });
    expect(screen.getByTestId('tx-options-region')).toHaveTextContent(
      /checked again before sending/
    );
    expect(screen.getByTestId('tx-options-continue')).toHaveTextContent('Continue');
  });

  it('lists auto-detect and multi-language and saved keyterms', async () => {
    render(
      <TranscribeOptionsDialog
        open
        onOpenChange={() => undefined}
        projectId="proj-1"
        fileCount={3}
        durationSeconds={7440}
        onConfirm={async () => undefined}
      />
    );
    await waitFor(() => {
      expect(screen.getByText(/3 files selected/)).toBeInTheDocument();
    });
    expect(screen.getByText(/2 h 04 min/)).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText('AcmeGrid')).toBeInTheDocument();
    });
    expect(screen.getByLabelText('Language')).toBeInTheDocument();
    expect(screen.getByLabelText('Expected speakers')).toHaveValue(2);
  });

  it('saves options then calls onConfirm when Continue is pressed', async () => {
    const onConfirm = jest.fn().mockResolvedValue(undefined);
    const onOpenChange = jest.fn();
    render(
      <TranscribeOptionsDialog
        open
        onOpenChange={onOpenChange}
        projectId="proj-1"
        fileCount={2}
        mode="redo"
        onConfirm={onConfirm}
      />
    );
    await waitFor(() => expect(screen.getByText('AcmeGrid')).toBeInTheDocument());
    fireEvent.click(screen.getByTestId('tx-options-continue'));
    await waitFor(() => {
      expect(mockedFlowJson).toHaveBeenCalledWith(
        '/api/projects/proj-1/interviews/transcription-options',
        expect.objectContaining({ method: 'PATCH' })
      );
      expect(onConfirm).toHaveBeenCalledWith(
        expect.objectContaining({
          language: 'auto',
          expectedSpeakers: 2,
          keyterms: ['AcmeGrid'],
        })
      );
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });
  });

  it('formatDurationLabel covers hour and minute shapes', () => {
    expect(formatDurationLabel(7440)).toBe('2 h 04 min');
    expect(formatDurationLabel(90)).toBe('1 min');
    expect(formatDurationLabel(12)).toBe('12s');
  });
});
