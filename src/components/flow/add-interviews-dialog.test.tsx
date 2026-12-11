/**
 * TEN-301 C2: Sources → Add interviews (Q1) shows speakers found + status.
 * Drives the dialog component named by the criterion check line.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  AddInterviewsDialog,
  interviewFooterSummary,
  interviewRowStatusLabel,
  interviewSegmentsCell,
  interviewSurveyCell,
  isInterviewMediaName,
  isInterviewTranscriptName,
  isInterviewUploadName,
} from './add-interviews-dialog';

const flowFetch = jest.fn();

jest.mock('@/lib/flow-api', () => ({
  flowFetch: (...args: unknown[]) => flowFetch(...args),
}));

describe('AddInterviewsDialog helpers (TEN-301 C2)', () => {
  it.each([
    ['notes.txt', true],
    ['clip.vtt', true],
    ['clip.srt', true],
    ['rev.docx', true],
    ['otter.TXT', true],
    ['video.mp4', false],
    ['sheet.csv', false],
  ])('accepts transcript %s → %s', (name, expected) => {
    expect(isInterviewTranscriptName(name)).toBe(expected);
  });

  it.each([
    ['take.mp3', true],
    ['clip.MP4', true],
    ['reel.mov', true],
    ['notes.txt', false],
    ['sheet.csv', false],
  ])('media name %s → %s', (name, expected) => {
    expect(isInterviewMediaName(name)).toBe(expected);
  });

  it.each([
    ['notes.txt', true],
    ['take.mp3', true],
    ['wave.xlsx', true],
    ['remesh.csv', true],
    ['photo.png', false],
  ])('upload name %s → %s', (name, expected) => {
    expect(isInterviewUploadName(name)).toBe(expected);
  });

  it.each([
    [{ status: 'ready', status_label: 'Ready' }, 'Ready'],
    [{ status: 'check_speakers' }, 'Check speakers'],
    [{ error: 'bad' }, 'Failed'],
  ])('status label for %j', (row, label) => {
    expect(interviewRowStatusLabel(row as never)).toBe(label);
  });

  it('summarises ready and speaker-check rows', () => {
    expect(
      interviewFooterSummary([
        { id: '1', filename: 'a.txt', status: 'ready' },
        { id: '2', filename: 'b.txt', status: 'check_speakers' },
        { id: '3', filename: 'c.txt', status: 'ready' },
      ])
    ).toBe('3 files · 2 ready · 1 needs a speaker check');
  });

  it.each([
    [
      { id: '1', filename: 'a.txt', survey_summary: 'R201 — matched on email' },
      { primary: 'R201 — matched on email', action: 'Edit link →' },
    ],
    [
      { id: '2', filename: 'b.txt' },
      { primary: 'Not matched', action: 'Pick respondents →' },
    ],
  ])('survey cell for unmatched vs matched', (row, expected) => {
    expect(interviewSurveyCell(row as never)).toEqual(expected);
  });

  it('shows segments summary or Add segments', () => {
    expect(
      interviewSegmentsCell({ id: '1', filename: 'a.txt', segments_summary: '18-34 · North' })
    ).toBe('18-34 · North');
    expect(interviewSegmentsCell({ id: '2', filename: 'b.txt' })).toBe('Add segments');
  });
});

describe('AddInterviewsDialog (TEN-301 C2 Q1 table)', () => {
  beforeEach(() => {
    flowFetch.mockReset();
  });

  it('uploads a transcript and shows speakers found + Ready status', async () => {
    flowFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        interview: {
          id: 'iv-1',
          filename: 'pair.txt',
          speakers_found: 'Interviewer · Sam Reed',
          status: 'ready',
          status_label: 'Ready',
          language: 'en',
          speakers: [
            { name: 'Moderator', role: 'interviewer' },
            { name: 'Sam Reed', role: 'participant' },
          ],
          passage_count: 2,
        },
      }),
    });

    render(<AddInterviewsDialog projectId="proj-1" open onOpenChange={() => undefined} />);

    const input = screen.getByLabelText('Choose interview files');
    const file = new File(['Moderator: Hi?\nSam Reed: Yes.\n'], 'pair.txt', {
      type: 'text/plain',
    });
    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => {
      expect(screen.getByText('Interviewer · Sam Reed')).toBeInTheDocument();
      expect(screen.getByText('Ready')).toBeInTheDocument();
    });
    expect(flowFetch).toHaveBeenCalledWith(
      '/api/projects/proj-1/interviews',
      expect.objectContaining({ method: 'POST' })
    );
  });

  it('shows Check speakers when an unnamed speaker is returned', async () => {
    flowFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        interview: {
          id: 'iv-2',
          filename: 'group.txt',
          speakers_found: 'Moderator + 2',
          status: 'check_speakers',
          status_label: 'Check speakers',
          speakers: [
            { id: 'v1', name: 'Moderator', role: 'interviewer' },
            { id: 'v2', name: 'Speaker 4', role: 'participant', flag: 'unnamed' },
            { id: 'v3', name: 'Robin Hale', role: 'participant' },
          ],
          passage_count: 3,
        },
      }),
    });

    render(<AddInterviewsDialog projectId="proj-1" open onOpenChange={() => undefined} />);
    const input = screen.getByLabelText('Choose interview files');
    fireEvent.change(input, {
      target: {
        files: [new File(['x'], 'group.txt', { type: 'text/plain' })],
      },
    });

    await waitFor(() => {
      expect(screen.getByText('Moderator + 2')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Check speakers' })).toBeInTheDocument();
      expect(screen.getByText('Speaker 4 unnamed')).toBeInTheDocument();
    });
  });

  it('opens speaker check from the Check speakers badge', async () => {
    flowFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        interview: {
          id: 'iv-3',
          filename: 'group.txt',
          speakers_found: 'Moderator + 2',
          status: 'check_speakers',
          status_label: 'Check speakers',
          speakers: [
            {
              id: 'v1',
              name: 'Moderator',
              role: 'interviewer',
              sample_line: 'Hello',
              talk_share: 0.4,
            },
            {
              id: 'v2',
              name: 'Speaker 4',
              role: 'participant',
              flag: 'unnamed',
              sample_line: 'Jump in',
              talk_share: 0.6,
            },
          ],
          passage_count: 2,
        },
      }),
    });

    render(<AddInterviewsDialog projectId="proj-1" open onOpenChange={() => undefined} />);
    fireEvent.change(screen.getByLabelText('Choose interview files'), {
      target: { files: [new File(['x'], 'group.txt', { type: 'text/plain' })] },
    });
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Check speakers' })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Check speakers' }));
    expect(await screen.findByText("Check who's speaking")).toBeInTheDocument();
    expect(screen.getByDisplayValue('Speaker 4')).toBeInTheDocument();
  });

  it('rejects a non-interview file without calling the API', async () => {
    render(<AddInterviewsDialog projectId="proj-1" open onOpenChange={() => undefined} />);
    fireEvent.change(screen.getByLabelText('Choose interview files'), {
      target: { files: [new File(['x'], 'photo.png', { type: 'image/png' })] },
    });
    await waitFor(() => {
      expect(screen.getByText('Failed')).toBeInTheDocument();
    });
    expect(flowFetch).not.toHaveBeenCalled();
  });

  it('previews a conversation workbook then imports selected sheets (L8 / C74)', async () => {
    flowFetch.mockImplementation(async (url: string) => {
      if (String(url).includes('conversation-preview')) {
        return {
          ok: true,
          json: async () => ({
            preview: {
              filename: 'conversation.xlsx',
              sheets: [
                {
                  name: 'Respondents',
                  ready: true,
                  status: '✓ ready',
                  mapping: 'Respondent ID → ID',
                },
                {
                  name: 'Responses',
                  ready: true,
                  status: '✓ ready',
                  mapping: 'Respondent ID · Question · Answer',
                },
              ],
              preview: {
                respondent_id: 'P-1',
                lines: ['Moderator 1 · Opening?', 'P-1 1 · First answer.'],
              },
            },
          }),
        };
      }
      return {
        ok: true,
        json: async () => ({
          conversation: { imported_count: 1, skipped_count: 0 },
          interviews: [
            {
              id: 'iv-c',
              filename: 'Casey.conversation',
              speakers_found: 'Moderator · Casey',
              status: 'ready',
              status_label: 'Ready',
              speakers: [
                { name: 'Moderator', role: 'interviewer' },
                {
                  name: 'Casey',
                  role: 'participant',
                  respondent_id: 'P-1',
                  segments: { 'Age band': '18-34' },
                },
              ],
              passage_count: 2,
              segments_summary: '18-34',
              label_style_label: 'Conversation spreadsheet',
            },
          ],
        }),
      };
    });

    render(<AddInterviewsDialog projectId="proj-1" open onOpenChange={() => undefined} />);
    fireEvent.change(screen.getByLabelText('Choose interview files'), {
      target: {
        files: [
          new File(['x'], 'conversation.xlsx', {
            type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          }),
        ],
      },
    });

    await waitFor(() => {
      expect(screen.getByText(/Conversation data · conversation.xlsx/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Remesh CSV · poll answers become segments/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Import 2 sheets/i }));

    await waitFor(() => {
      expect(screen.getByText('Moderator · Casey')).toBeInTheDocument();
      expect(screen.getByText('Ready')).toBeInTheDocument();
    });
    expect(flowFetch).toHaveBeenCalledWith(
      '/api/projects/proj-1/interviews/conversation-preview',
      expect.objectContaining({ method: 'POST' })
    );
    expect(flowFetch).toHaveBeenCalledWith(
      '/api/projects/proj-1/interviews',
      expect.objectContaining({ method: 'POST' })
    );
  });

  it('shows the K1 unsupported-file failure for a bad extension (TEN-301 C96)', async () => {
    render(<AddInterviewsDialog projectId="proj-1" open onOpenChange={() => undefined} />);
    fireEvent.change(screen.getByLabelText('Choose interview files'), {
      target: {
        files: [new File(['x'], 'Notes.pages', { type: 'application/octet-stream' })],
      },
    });
    expect(await screen.findByTestId('interview-edge-failures')).toBeTruthy();
    expect(screen.getByText(/Notes\.pages isn't a supported file/i)).toBeTruthy();
    expect(screen.getByText(/Export it as \.docx or \.txt/i)).toBeTruthy();
  });

  it('shows the K1 no-survey-match warn when participants have no respondent id', async () => {
    flowFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        interview: {
          id: 'iv-u',
          filename: 'solo.txt',
          speakers_found: 'Interviewer · Pat',
          status: 'ready',
          status_label: 'Ready',
          speakers: [
            { name: 'Moderator', role: 'interviewer' },
            { name: 'Pat', role: 'participant' },
            { name: 'Quinn', role: 'participant' },
          ],
          passage_count: 3,
          survey_summary: 'Not matched',
        },
      }),
    });

    render(<AddInterviewsDialog projectId="proj-1" open onOpenChange={() => undefined} />);
    fireEvent.change(screen.getByLabelText('Choose interview files'), {
      target: { files: [new File(['x'], 'solo.txt', { type: 'text/plain' })] },
    });

    expect(await screen.findByText(/matched these 2 people/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Link by hand' })).toBeTruthy();
  });
});
