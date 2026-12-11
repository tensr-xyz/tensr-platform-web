/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  TranscriptToolsPanel,
  formatHitLine,
  replaceTickedLabel,
  selectedHitIds,
  transcriptHitsLabel,
} from './transcript-tools-panel';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(),
}));

import { flowJson } from '@/lib/flow-api';

const mockedFlowJson = flowJson as jest.MockedFunction<typeof flowJson>;

describe('transcript tools helpers', () => {
  it('labels hits and ticked replace counts', () => {
    expect(transcriptHitsLabel(7, 5)).toBe('7 hits in 5 files');
    expect(transcriptHitsLabel(1, 1)).toBe('1 hit in 1 file');
    expect(replaceTickedLabel(6)).toBe('Replace 6 ticked');
    expect(
      formatHitLine({
        id: '1',
        file_label: 'UK04',
        start: '08:19',
        snippet: '…with North gate I never…',
      })
    ).toContain('UK04 · 08:19');
  });

  it('selectedHitIds keeps only ticked rows', () => {
    const hits = [
      { id: 'a', filename: 'a.txt' },
      { id: 'b', filename: 'b.txt' },
      { id: 'c', filename: 'c.txt' },
    ];
    expect(selectedHitIds(hits, new Set(['a', 'c']))).toEqual(['a', 'c']);
  });
});

describe('TranscriptToolsPanel', () => {
  beforeEach(() => {
    mockedFlowJson.mockReset();
  });

  it('finds hits, unticks one, replaces only ticked', async () => {
    mockedFlowJson.mockImplementation(async (path: string, init?: RequestInit) => {
      if (path.includes('transcript-actions')) {
        return {
          file_label: 'FR03',
          has_baseline: true,
          reset_hint: 'undoes translation, speaker labels and annotations',
          retranscribe_warning: {
            hand_segment_count: 3,
            message: 'Redo transcription will drop the 3 segments you added by hand to this file.',
          },
          duplicate_merge_count: 4,
          ambiguous_names: [
            {
              name: 'Hannah',
              message: '"Hannah" matches 2 people · pick by file name',
              options: [
                { person_id: '1', filenames: ['east.txt'], file_labels: ['east'] },
                { person_id: '2', filenames: ['west.txt'], file_labels: ['west'] },
              ],
            },
          ],
        };
      }
      if (path.endsWith('/transcripts/find')) {
        return {
          summary: '3 hits in 3 files',
          hit_count: 3,
          file_count: 3,
          hits: [
            {
              id: 'h1',
              file_label: 'A01',
              start: '01:00',
              snippet: '…AlphaCo…',
              filename: 'a01.txt',
            },
            {
              id: 'h2',
              file_label: 'A02',
              start: '02:00',
              snippet: '…AlphaCo…',
              filename: 'a02.txt',
            },
            {
              id: 'h3',
              file_label: 'A03',
              start: '03:00',
              snippet: '…AlphaCo…',
              filename: 'a03.txt',
            },
          ],
        };
      }
      if (path.endsWith('/transcripts/replace')) {
        const body = JSON.parse(String(init?.body || '{}'));
        expect(body.hit_ids).toEqual(['h1', 'h2']);
        expect(body.replace_all).toBe(false);
        return { summary: 'Replaced 2 in 2 files', files_changed: 2 };
      }
      return {};
    });

    render(<TranscriptToolsPanel projectId="proj-1" interviewId="iv-1" />);

    await screen.findByText(/Redo transcription will drop the 3 segments/);
    expect(screen.getByText(/"Hannah" matches 2 people/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Merge duplicates \(4\)/ })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Find'), { target: { value: 'AlphaCo' } });
    fireEvent.change(screen.getByLabelText('Replace'), { target: { value: 'Alpha Co' } });
    fireEvent.click(screen.getByRole('button', { name: 'Find' }));

    await screen.findByText('3 hits in 3 files');
    const third = screen.getByLabelText(/A03 · 03:00/);
    fireEvent.click(third);

    fireEvent.click(screen.getByRole('button', { name: 'Replace 2 ticked' }));
    await waitFor(() => expect(screen.getByText(/Replaced 2 in 2 files/)).toBeInTheDocument());
  });

  it('reset transcript posts to the selected interview', async () => {
    mockedFlowJson.mockImplementation(async (path: string) => {
      if (path.includes('transcript-actions')) {
        return { file_label: 'S01', has_baseline: true, reset_hint: 'undoes translation' };
      }
      if (path.includes('reset-transcript')) {
        return { reset: true };
      }
      return {};
    });

    render(<TranscriptToolsPanel projectId="proj-2" interviewId="iv-9" />);
    await screen.findByText('undoes translation');
    const reset = screen.getByRole('button', { name: 'Reset transcript' });
    expect(reset).not.toBeDisabled();
    fireEvent.click(reset);
    await waitFor(() =>
      expect(mockedFlowJson).toHaveBeenCalledWith(
        '/api/projects/proj-2/interviews/iv-9/reset-transcript',
        expect.objectContaining({ method: 'POST' })
      )
    );
  });

  it('picks ambiguous name by file name', async () => {
    mockedFlowJson.mockImplementation(async (path: string) => {
      if (path.includes('transcript-actions')) {
        return {
          file_label: 'S01',
          has_baseline: true,
          ambiguous_names: [
            {
              name: 'Morgan',
              message: '"Morgan" matches 2 people · pick by file name',
              options: [
                { filenames: ['north_panel.txt'], file_labels: ['north_panel'] },
                { filenames: ['south_panel.txt'], file_labels: ['south_panel'] },
              ],
            },
          ],
        };
      }
      if (path.includes('resolve-ambiguous')) {
        return { message: 'Using "south_panel" for "Morgan"' };
      }
      return {};
    });

    render(<TranscriptToolsPanel projectId="proj-3" interviewId="iv-3" />);
    await screen.findByText(/"Morgan" matches 2 people/);
    fireEvent.click(screen.getByRole('button', { name: 'south_panel' }));
    await waitFor(() =>
      expect(mockedFlowJson).toHaveBeenCalledWith(
        '/api/projects/proj-3/interview-speakers/resolve-ambiguous',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ name: 'Morgan', filename: 'south_panel.txt' }),
        })
      )
    );
  });
});
