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

  /** Live FileList that empties when input.value is cleared (browser behaviour). */
  function mountLiveFileList(input: HTMLInputElement, files: File[]) {
    let live = [...files];
    const list = {
      get length() {
        return live.length;
      },
      item(index: number) {
        return live[index] ?? null;
      },
      *[Symbol.iterator]() {
        yield* live;
      },
    } as FileList;
    Object.defineProperty(input, 'files', {
      configurable: true,
      get: () => list,
    });
    Object.defineProperty(input, 'value', {
      configurable: true,
      get: () => (live.length ? 'C:\\fakepath\\chosen' : ''),
      set(next: string) {
        if (next === '') live = [];
      },
    });
  }

  function mockInterviewUpload(id: string, filename: string) {
    return {
      ok: true,
      json: async () => ({
        interview: {
          id,
          filename,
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
    };
  }

  it('uploads a transcript and shows speakers found + Ready status', async () => {
    flowFetch.mockResolvedValue(mockInterviewUpload('iv-1', 'pair.txt'));

    render(<AddInterviewsDialog projectId="proj-1" open onOpenChange={() => undefined} />);

    const input = screen.getByLabelText('Choose interview files') as HTMLInputElement;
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

  it.each([
    {
      label: 'two plain transcripts',
      files: [
        new File(['Moderator: Hi?\nSam Reed: Yes.\n'], 'session-north.txt', {
          type: 'text/plain',
        }),
        new File(['Moderator: Ready?\nSam Reed: Go.\n'], 'session-south.txt', {
          type: 'text/plain',
        }),
      ],
    },
    {
      label: 'vtt then srt captions',
      files: [
        new File(['WEBVTT\n\n00:00.000 --> 00:01.000\nModerator: Hi'], 'captions.vtt', {
          type: 'text/vtt',
        }),
        new File(['1\n00:00:00,000 --> 00:00:01,000\nModerator: Hi'], 'captions.srt', {
          type: 'application/x-subrip',
        }),
      ],
    },
    {
      label: 'docx plus otter-style txt',
      files: [
        new File(['Moderator: Open.\nJordan: Reply.'], 'rev-export.docx', {
          type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        }),
        new File(['Unknown Speaker 0\nHello\nUnknown Speaker 1\nHi'], 'otter-notes.TXT', {
          type: 'text/plain',
        }),
      ],
    },
  ])(
    'copies a live FileList before clearing so choose-files still uploads ($label)',
    async ({ files }) => {
      flowFetch
        .mockResolvedValueOnce(mockInterviewUpload('iv-a', files[0].name))
        .mockResolvedValueOnce(mockInterviewUpload('iv-b', files[1].name));

      render(<AddInterviewsDialog projectId="proj-1" open onOpenChange={() => undefined} />);
      const input = screen.getByLabelText('Choose interview files') as HTMLInputElement;
      mountLiveFileList(input, files);
      fireEvent.change(input);

      await waitFor(() => {
        expect(flowFetch).toHaveBeenCalledTimes(2);
      });
      expect(flowFetch).toHaveBeenNthCalledWith(
        1,
        '/api/projects/proj-1/interviews',
        expect.objectContaining({ method: 'POST' })
      );
      expect(flowFetch).toHaveBeenNthCalledWith(
        2,
        '/api/projects/proj-1/interviews',
        expect.objectContaining({ method: 'POST' })
      );
      expect(await screen.findAllByText('Interviewer · Sam Reed')).toHaveLength(2);
      expect(input.value).toBe('');
    }
  );

  it.each([
    {
      label: 'drop two text transcripts',
      names: ['dropped-a.txt', 'dropped-b.txt'],
    },
    {
      label: 'drop vtt and srt',
      names: ['drop-captions.vtt', 'drop-captions.srt'],
    },
    {
      label: 'drop docx and otter txt',
      names: ['drop-rev.docx', 'drop-otter.txt'],
    },
  ])('drop zone uploads files on drop ($label)', async ({ names }) => {
    flowFetch
      .mockResolvedValueOnce(mockInterviewUpload('iv-d1', names[0]))
      .mockResolvedValueOnce(mockInterviewUpload('iv-d2', names[1]));

    render(<AddInterviewsDialog projectId="proj-1" open onOpenChange={() => undefined} />);
    const zone = screen.getByTestId('add-interviews-drop');
    const dropped = names.map(
      name => new File([`Moderator: Hi\nGuest: Hello`], name, { type: 'text/plain' })
    );
    fireEvent.drop(zone, {
      dataTransfer: { files: dropped },
    });

    await waitFor(() => {
      expect(flowFetch).toHaveBeenCalledTimes(2);
    });
    expect(await screen.findAllByText('Interviewer · Sam Reed')).toHaveLength(2);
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

  it.each([
    ['broken-upload.docx', "broken-upload.docx couldn't be read"],
    ['shell.docx', "shell.docx couldn't be read"],
    ['bad-xml.docx', "bad-xml.docx couldn't be read"],
  ])(
    'shows the K1 unreadable-file failure when POST returns structured edge for %s (C96)',
    async (filename, title) => {
      flowFetch.mockResolvedValue({
        ok: false,
        status: 400,
        text: async () =>
          JSON.stringify({
            detail: {
              message: title,
              edge: {
                kind: 'unreadable_file',
                tone: 'error',
                title,
                body: 'Export it as .docx or .txt and add it again.',
                filename,
                actions: [],
              },
            },
          }),
      });

      render(<AddInterviewsDialog projectId="proj-1" open onOpenChange={() => undefined} />);
      const bytes = new Uint8Array([0, 1, 2, 3, 255]);
      fireEvent.change(screen.getByLabelText('Choose interview files'), {
        target: {
          files: [new File([bytes], filename, { type: 'application/octet-stream' })],
        },
      });

      expect(await screen.findByTestId('interview-edge-failures')).toBeTruthy();
      expect(screen.getByText(title)).toBeTruthy();
      expect(screen.getByText(/Export it as \.docx or \.txt/i)).toBeTruthy();
      expect(flowFetch).toHaveBeenCalledWith(
        '/api/projects/proj-1/interviews',
        expect.objectContaining({ method: 'POST' })
      );
    }
  );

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

describe('AddInterviewsDialog survey link sheet + duplicates (TEN-301 C4)', () => {
  beforeEach(() => {
    flowFetch.mockReset();
  });

  it('Upload sheet opens the name→ID file picker and posts survey-link-from-sheet', async () => {
    flowFetch.mockImplementation(async (path: string, init?: { method?: string }) => {
      if (String(path).includes('survey-link-from-sheet')) {
        return {
          ok: true,
          json: async () => ({ linked_count: 2, message: 'Linked 2 participants.' }),
        };
      }
      if (String(path).endsWith('/interviews') && (!init?.method || init.method === 'GET')) {
        return {
          ok: true,
          json: async () => ({
            interviews: [
              {
                id: 'iv-1',
                filename: 'solo.txt',
                speakers_found: 'Interviewer · Pat',
                status: 'ready',
                status_label: 'Ready',
                speakers: [
                  { name: 'Host', role: 'interviewer' },
                  {
                    name: 'Pat',
                    role: 'participant',
                    match_method: 'hand',
                    respondent_id: '201',
                    survey_label: 'R201 — linked by hand',
                    segments: { 'Age band': '18-34' },
                  },
                ],
                survey_summary: 'R201 — linked by hand',
                segments_summary: '18-34',
              },
            ],
          }),
        };
      }
      return {
        ok: true,
        json: async () => ({
          interview: {
            id: 'iv-1',
            filename: 'solo.txt',
            speakers_found: 'Interviewer · Pat',
            status: 'ready',
            status_label: 'Ready',
            speakers: [
              { name: 'Host', role: 'interviewer' },
              { name: 'Pat', role: 'participant' },
            ],
            passage_count: 2,
          },
        }),
      };
    });

    render(<AddInterviewsDialog projectId="proj-sheet" open onOpenChange={() => undefined} />);

    const choose = screen.getByLabelText('Choose interview files') as HTMLInputElement;
    fireEvent.change(choose, {
      target: {
        files: [new File(['Host: Hi?\nPat: Yes.\n'], 'solo.txt', { type: 'text/plain' })],
      },
    });
    await waitFor(() => expect(screen.getByText('Ready')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: 'Upload sheet' }));
    const sheetInput = screen.getByTestId('survey-link-sheet-input') as HTMLInputElement;
    expect(sheetInput).toBeTruthy();
    expect(screen.queryByText(/Check who/i)).toBeNull();

    fireEvent.change(sheetInput, {
      target: {
        files: [new File(['Name,Respondent ID\nPat,201\n'], 'links.csv', { type: 'text/csv' })],
      },
    });

    await waitFor(() => {
      expect(flowFetch).toHaveBeenCalledWith(
        '/api/projects/proj-sheet/interviews/survey-link-from-sheet',
        expect.objectContaining({ method: 'POST' })
      );
      expect(screen.getByText(/Linked 2 participants/i)).toBeInTheDocument();
    });
  });

  it('re-upload of the same file shows Already imported with Skip and Replace', async () => {
    let call = 0;
    flowFetch.mockImplementation(async () => {
      call += 1;
      if (call === 1) {
        return {
          ok: true,
          json: async () => ({
            interview: {
              id: 'iv-1',
              filename: 'dup.txt',
              speakers_found: 'Interviewer · Pat',
              status: 'ready',
              status_label: 'Ready',
              speakers: [{ name: 'Pat', role: 'participant' }],
            },
          }),
        };
      }
      return {
        ok: false,
        status: 409,
        text: async () =>
          JSON.stringify({
            detail: {
              kind: 'duplicate_filename',
              filename: 'dup.txt',
              existing_id: 'iv-1',
              actions: [
                { id: 'skip', label: 'Skip' },
                { id: 'replace', label: 'Replace' },
              ],
            },
          }),
      };
    });

    render(<AddInterviewsDialog projectId="proj-dup" open onOpenChange={() => undefined} />);
    const input = screen.getByLabelText('Choose interview files') as HTMLInputElement;
    const file = new File(['Host: Q?\nPat: A.\n'], 'dup.txt', { type: 'text/plain' });
    fireEvent.change(input, { target: { files: [file] } });
    await waitFor(() => expect(screen.getByText('Ready')).toBeInTheDocument());

    fireEvent.change(input, { target: { files: [file] } });
    await waitFor(() => {
      expect(screen.getByText('Already imported')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Skip' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Replace' })).toBeTruthy();
    });
  });

  it('keeps Add interviews open while Check speakers is shown', async () => {
    flowFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        interview: {
          id: 'iv-1',
          filename: 'group.txt',
          speakers_found: 'Moderator + 5',
          status: 'check_speakers',
          status_label: 'Check speakers',
          speakers: [
            { id: 's1', name: 'Moderator', role: 'interviewer' },
            { id: 's2', name: 'Speaker 4', role: 'participant', flag: 'unnamed' },
          ],
          passage_count: 4,
        },
      }),
    });

    const onOpenChange = jest.fn();
    render(<AddInterviewsDialog projectId="proj-nest" open onOpenChange={onOpenChange} />);
    const input = screen.getByLabelText('Choose interview files') as HTMLInputElement;
    fireEvent.change(input, {
      target: {
        files: [
          new File(['Moderator: Hi?\nSpeaker 4: Yes.\n'], 'group.txt', { type: 'text/plain' }),
        ],
      },
    });
    await waitFor(() => expect(screen.getByText('Check speakers')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Check speakers' }));
    await waitFor(() => expect(screen.getByText(/Check who/i)).toBeInTheDocument());
    expect(screen.getByText('Add interviews')).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });
});
