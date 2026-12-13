/**
 * TEN-301 C4: Interviews tab Age band filter (check line).
 * TEN-301 C96: K1 empty / bad-file / no-survey-match edge states.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { InterviewsScreen, interviewsAgeBandOptions, passageCodes } from './interviews-screen';

const flowJson = jest.fn();
const flowFetch = jest.fn();

jest.mock('@/lib/flow-api', () => ({
  flowJson: (...args: unknown[]) => flowJson(...args),
  flowFetch: (...args: unknown[]) => flowFetch(...args),
}));

jest.mock('@/components/flow/add-interviews-dialog', () => ({
  AddInterviewsDialog: ({ open }: { open: boolean }) =>
    open ? <div data-testid="add-interviews-open">Add interviews</div> : null,
}));

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

jest.mock('@/components/ui/select', () => ({
  ChoiceSelect: ({
    value,
    onValueChange,
    options,
    'aria-label': ariaLabel,
  }: {
    value: string;
    onValueChange: (value: string) => void;
    options: { value: string; label: string }[];
    'aria-label'?: string;
  }) => (
    <select
      aria-label={ariaLabel}
      value={value}
      onChange={event => onValueChange(event.target.value)}
    >
      {options.map(option => (
        <option key={option.value || 'all'} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  ),
}));

describe('interviews helpers', () => {
  it('lists the codes stored on a passage', () => {
    expect(
      passageCodes(
        [
          { passage_id: 'a', code: 'Price' },
          { passage_id: 'b', code: 'Trust' },
          { passage_id: 'a', code: '' },
        ],
        'a'
      )
    ).toEqual(['Price']);
  });

  it('builds Age band filter options', () => {
    expect(interviewsAgeBandOptions(['18-34', '55+'])).toEqual([
      { value: '', label: 'Age band' },
      { value: '18-34', label: '18-34' },
      { value: '55+', label: '55+' },
    ]);
  });
});

describe('InterviewsScreen Age band filter (TEN-301 C4)', () => {
  beforeEach(() => {
    flowJson.mockReset();
    flowFetch.mockReset();
  });

  it('requests segment=Age band when the filter changes', async () => {
    flowJson.mockImplementation(async (path: string) => {
      if (String(path).includes('segment=')) {
        return {
          interviews: [
            {
              id: 'iv-young',
              filename: 'young.txt',
              passage_count: 2,
              passages_index: [],
              segments_summary: '18-34',
            },
          ],
          themes: [],
          count_label: '1 of 2 interviews',
          segment_values: { 'Age band': ['18-34', '35-54'] },
        };
      }
      return {
        interviews: [
          {
            id: 'iv-young',
            filename: 'young.txt',
            passage_count: 2,
            passages_index: [],
            segments_summary: '18-34',
          },
          {
            id: 'iv-mid',
            filename: 'mid.txt',
            passage_count: 1,
            passages_index: [],
            segments_summary: '35-54',
          },
        ],
        themes: [],
        count_label: '2 of 2 interviews',
        segment_values: { 'Age band': ['18-34', '35-54'] },
      };
    });

    render(<InterviewsScreen projectId="proj-1" />);

    await waitFor(() => expect(screen.getByLabelText('Age band')).toBeInTheDocument());
    expect(flowJson).toHaveBeenCalledWith('/api/projects/proj-1/interviews');
    fireEvent.change(screen.getByLabelText('Age band'), { target: { value: '18-34' } });

    await waitFor(() =>
      expect(
        flowJson.mock.calls.some(call =>
          /\/api\/projects\/proj-1\/interviews\?.*segment=Age(\+|%20)band&value=18-34/.test(
            String(call[0])
          )
        )
      ).toBe(true)
    );
  });

  it('shows How each file was read (TEN-301 C64 / L2)', async () => {
    flowJson.mockResolvedValue({
      interviews: [
        {
          id: 'iv-mr',
          filename: 'UK05.docx',
          passage_count: 2,
          passages_index: [],
          label_style: 'mr',
          label_style_label: 'M: / R: labels',
          read_status: '2 speakers · roles set',
          read_status_tone: 'ok',
        },
        {
          id: 'iv-group',
          filename: 'Group2.docx',
          passage_count: 4,
          passages_index: [],
          label_style: 'no_speaker_ids',
          label_style_label: 'No speaker IDs for participants',
          read_status: 'counted as 1 voice · counts unreliable',
          read_status_tone: 'warn',
          counts_unreliable: true,
        },
      ],
      themes: [],
      count_label: '2 of 2 interviews',
      segment_values: { 'Age band': [] },
    });

    render(<InterviewsScreen projectId="proj-1" />);
    expect(
      await screen.findByRole('region', { name: 'How each file was read' })
    ).toBeInTheDocument();
    expect(screen.getByText('M: / R: labels')).toBeInTheDocument();
    expect(screen.getByText('No speaker IDs for participants')).toBeInTheDocument();
    expect(screen.getByText(/audio up to 5 GB/)).toBeInTheDocument();
  });

  it('opens Participants and segments (TEN-301 C31 / J3)', async () => {
    flowJson.mockImplementation(async (path: string) => {
      if (String(path).includes('interview-participants')) {
        return {
          summary: '2 speakers · 2 files · only confirmed speakers are analysed',
          speaker_count: 2,
          file_count: 2,
          participants: [
            {
              person_id: 'p1',
              name: 'Ava',
              role: 'participant',
              role_label: 'Participant',
              confirmed: true,
              confirmation_status: 'Confirmed',
              files_label: 'P01',
              voices: [{ interview_id: 'iv-young', speaker_id: 'v1' }],
            },
          ],
        };
      }
      return {
        interviews: [
          {
            id: 'iv-young',
            filename: 'young.txt',
            passage_count: 2,
            passages_index: [],
          },
        ],
        themes: [],
        count_label: '1 of 1 interviews',
        segment_values: { 'Age band': [] },
      };
    });

    render(<InterviewsScreen projectId="proj-1" />);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Participants and segments' })).toBeInTheDocument()
    );
    fireEvent.click(screen.getByRole('button', { name: 'Participants and segments' }));
    expect(
      await screen.findByRole('heading', { name: 'Participants and segments' })
    ).toBeInTheDocument();
    expect(await screen.findByText('Ava')).toBeInTheDocument();
  });
});

describe('InterviewsScreen edge states (TEN-301 C96)', () => {
  beforeEach(() => {
    flowJson.mockReset();
    flowFetch.mockReset();
  });

  it('shows a labelled loading state before the empty Interviews tab (QA 12 Dec)', async () => {
    let resolveList: (value: unknown) => void = () => undefined;
    const listPromise = new Promise(resolve => {
      resolveList = resolve;
    });
    flowJson.mockImplementation((path: string) => {
      if (String(path).includes('/interviews') && !String(path).includes('edge-states')) {
        return listPromise;
      }
      if (String(path).includes('edge-states')) {
        return Promise.resolve({ heading: 'When things go wrong', edge_states: [] });
      }
      if (String(path).includes('interview-privacy')) {
        return Promise.resolve({});
      }
      if (String(path).includes('/markets')) {
        return Promise.resolve({ market_count: 0 });
      }
      return Promise.resolve({});
    });

    render(<InterviewsScreen projectId="proj-loading" />);
    const loading = await screen.findByTestId('interview-edge-loading');
    expect(loading).toHaveAttribute('aria-busy', 'true');
    expect(loading.textContent || '').toMatch(/loading interviews/i);
    expect(screen.queryByTestId('interview-edge-empty')).toBeNull();

    resolveList({
      interviews: [],
      themes: [],
      count_label: '0 of 0 interviews',
      segment_values: { 'Age band': [] },
      empty_edge: {
        kind: 'empty_interviews',
        eyebrow: 'Interviews tab · no interviews yet',
        title: 'Add interviews to sit next to your survey',
        body: 'Upload transcripts or recordings.',
        cards: [
          {
            id: 'upload',
            title: 'Upload',
            body: '.docx .txt .vtt .srt, audio, video',
            enabled: true,
          },
          { id: 'import', title: 'Import', body: 'Later', enabled: false },
        ],
        hint: 'No guide yet?',
      },
      edge_failures: [],
    });

    expect(await screen.findByTestId('interview-edge-empty')).toBeTruthy();
    expect(screen.queryByTestId('interview-edge-loading')).toBeNull();
  });

  it('shows the K1 empty Interviews tab when there are no interviews', async () => {
    flowJson.mockResolvedValue({
      interviews: [],
      themes: [],
      count_label: '0 of 0 interviews',
      segment_values: { 'Age band': [] },
      empty_edge: {
        kind: 'empty_interviews',
        eyebrow: 'Interviews tab · no interviews yet',
        title: 'Add interviews to sit next to your survey',
        body: 'Upload transcripts or recordings.',
        cards: [
          { id: 'upload', title: 'Upload', body: '.docx .txt', enabled: true },
          { id: 'import', title: 'Import', body: 'Later', enabled: false },
        ],
        hint: 'No guide yet? Add one in Details so answers follow your questions',
      },
      edge_failures: [],
    });

    render(<InterviewsScreen projectId="proj-empty" />);
    expect(await screen.findByTestId('interview-edge-empty')).toBeTruthy();
    expect(screen.getByText(/sit next to your survey/i)).toBeTruthy();
    expect(screen.getByText(/No guide yet/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Upload/i }));
    expect(await screen.findByTestId('add-interviews-open')).toBeTruthy();
  });

  it.each([
    {
      id: 'iv-solo',
      filename: 'solo.txt',
      label: 'solo transcript already present',
    },
    {
      id: 'iv-group',
      filename: 'group-session.docx',
      label: 'docx group already present',
    },
    {
      id: 'iv-media',
      filename: 'pair.mp4',
      label: 'media interview already present',
    },
  ])(
    'populated tab + Add transcripts opens Add interviews ($label) — TEN-301 C74',
    async ({ id, filename }) => {
      flowJson.mockResolvedValue({
        interviews: [
          {
            id,
            filename,
            passage_count: 2,
            passages_index: [{ passage_id: 'p1', speaker: 'Ava', start: '0:01' }],
            speakers: [{ id: 'v1', name: 'Ava', role: 'participant' }],
          },
        ],
        themes: [],
        count_label: '1 of 1 interviews',
        segment_values: { 'Age band': [] },
        edge_failures: [],
      });
      flowFetch.mockResolvedValue({
        ok: true,
        json: async () => ({ passages: [] }),
      });

      render(<InterviewsScreen projectId={`proj-c74-${id}`} />);
      const addBtn = await screen.findByRole('button', { name: /\+ Add transcripts/i });
      expect(screen.queryByTestId('add-interviews-open')).toBeNull();
      // Hint lists conversation sheets so chatbot .xlsx/.csv are not "unsupported".
      expect(addBtn.textContent || '').toMatch(/conversation/i);
      fireEvent.click(addBtn);
      expect(await screen.findByTestId('add-interviews-open')).toBeTruthy();
      // Narrow transcript-only input stays unused for this entry (Replace file only).
      expect(flowFetch).not.toHaveBeenCalledWith(
        expect.stringMatching(/\/interviews$/),
        expect.objectContaining({ method: 'POST' })
      );
    }
  );

  it('hides the No guide yet CTA when empty_edge says the guide is already set', async () => {
    flowJson.mockResolvedValue({
      interviews: [],
      themes: [],
      count_label: '0 of 0 interviews',
      segment_values: { 'Age band': [] },
      empty_edge: {
        kind: 'empty_interviews',
        eyebrow: 'Interviews tab · no interviews yet',
        title: 'Add interviews to sit next to your survey',
        body: 'Upload transcripts or recordings.',
        cards: [
          { id: 'upload', title: 'Upload', body: '.docx .txt', enabled: true },
          { id: 'import', title: 'Import', body: 'Later', enabled: false },
        ],
        hint: '',
      },
      edge_failures: [],
    });

    render(<InterviewsScreen projectId="proj-empty-guided" />);
    expect(await screen.findByTestId('interview-edge-empty')).toBeTruthy();
    expect(screen.getByText(/sit next to your survey/i)).toBeTruthy();
    expect(screen.queryByText(/No guide yet/i)).toBeNull();
  });

  it('shows the K1 no-survey-match failure from the interviews list', async () => {
    flowJson.mockImplementation(async (path: string) => {
      if (String(path).includes('/passages')) {
        if (String(path).endsWith('/passages') || /\/passages$/.test(String(path))) {
          return {
            passages: [{ passage_id: 'p1', speaker: 'Ava', text: 'Hi', start: '0:01' }],
          };
        }
        return { passage: { passage_id: 'p1', speaker: 'Ava', text: 'Hi', start: '0:01' } };
      }
      if (String(path).includes('/edge-states')) {
        return {
          heading: 'When things go wrong',
          edge_states: [
            {
              kind: 'no_survey_match',
              severity: 'warn',
              title: 'No survey respondents matched these 4 people',
              body: 'No IDs or emails in the files. Link them by hand, or upload a sheet of name → respondent ID.',
              unmatched_count: 4,
              actions: ['Link by hand', 'Upload sheet', 'Leave unlinked'],
            },
          ],
        };
      }
      return {
        interviews: [
          {
            id: 'iv-1',
            filename: 'solo.txt',
            passage_count: 1,
            passages_index: [{ passage_id: 'p1', speaker: 'Ava', start: '0:01' }],
            speakers: [{ id: 'v1', name: 'Ava', role: 'participant' }],
          },
        ],
        themes: [],
        count_label: '1 of 1 interviews',
        segment_values: { 'Age band': [] },
        // Centre must not paint this even when GET /interviews still returns it.
        edge_failures: [
          {
            kind: 'no_survey_match',
            tone: 'warn',
            title: 'No survey respondents matched these 4 people',
            body: 'No IDs or emails in the files. Link them by hand, or upload a sheet of name → respondent ID.',
            unmatched_count: 4,
            actions: [
              { id: 'link_by_hand', label: 'Link by hand' },
              { id: 'upload_sheet', label: 'Upload sheet' },
              { id: 'leave_unlinked', label: 'Leave unlinked' },
            ],
          },
        ],
      };
    });

    render(<InterviewsScreen projectId="proj-unmatched" />);
    expect(await screen.findByTestId('edge-state-no_survey_match')).toBeTruthy();
    expect(screen.getByText(/matched these 4 people/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Link by hand' })).toBeTruthy();
    expect(screen.getAllByText(/matched these 4 people/i)).toHaveLength(1);
    expect(screen.queryByTestId('interview-edge-failures')).toBeNull();
  });

  it('Leave unlinked POSTs leave-unlinked so the card stays clear after reload', async () => {
    flowJson.mockImplementation(async (path: string, init?: { method?: string }) => {
      const url = String(path);
      if (url.includes('/leave-unlinked') && init?.method === 'POST') {
        return { updated_count: 2, left_unlinked_people: 2, edge_failures: [] };
      }
      if (url.includes('/edge-states')) {
        return {
          heading: 'When things go wrong',
          edge_states: [
            {
              kind: 'no_survey_match',
              severity: 'warn',
              title: 'No survey respondents matched these 3 people',
              body: 'No IDs or emails in the files.',
              unmatched_count: 3,
              actions: ['Link by hand', 'Upload sheet', 'Leave unlinked'],
            },
          ],
        };
      }
      if (url.includes('/passages')) {
        return {
          passages: [{ passage_id: 'p1', speaker: 'Ava', text: 'Hi', start: '0:01' }],
        };
      }
      return {
        interviews: [
          {
            id: 'iv-1',
            filename: 'solo.txt',
            passage_count: 1,
            passages_index: [{ passage_id: 'p1', speaker: 'Ava', start: '0:01' }],
            speakers: [{ id: 'v1', name: 'Ava', role: 'participant' }],
          },
        ],
        themes: [],
        count_label: '1 of 1 interviews',
        segment_values: { 'Age band': [] },
        edge_failures: [
          {
            kind: 'no_survey_match',
            tone: 'warn',
            title: 'No survey respondents matched these 3 people',
            body: 'No IDs or emails in the files.',
            unmatched_count: 3,
            actions: [
              { id: 'link_by_hand', label: 'Link by hand' },
              { id: 'upload_sheet', label: 'Upload sheet' },
              { id: 'leave_unlinked', label: 'Leave unlinked' },
            ],
          },
        ],
      };
    });

    render(<InterviewsScreen projectId="proj-leave-unlinked" />);
    expect(await screen.findByRole('button', { name: 'Leave unlinked' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Leave unlinked' }));
    await waitFor(() => {
      expect(flowJson).toHaveBeenCalledWith(
        '/api/projects/proj-leave-unlinked/interviews/leave-unlinked',
        expect.objectContaining({ method: 'POST' })
      );
    });
  });

  it('shows no_survey_match once (side When things go wrong), not centre + side (C96 QA)', async () => {
    // Fails if: GET /interviews edge_failures and GET …/edge-states both paint the card.
    const matchCard = {
      kind: 'no_survey_match',
      tone: 'warn',
      severity: 'warn',
      title: 'No survey respondents matched these 6 people',
      body: 'No IDs or emails in the files. Link them by hand, or upload a sheet of name → respondent ID.',
      unmatched_count: 6,
      actions: [
        { id: 'link_by_hand', label: 'Link by hand' },
        { id: 'upload_sheet', label: 'Upload sheet' },
        { id: 'leave_unlinked', label: 'Leave unlinked' },
      ],
    };
    flowJson.mockImplementation(async (path: string) => {
      const url = String(path);
      if (url.includes('/edge-states')) {
        return {
          heading: 'When things go wrong',
          edge_states: [
            {
              ...matchCard,
              actions: ['Link by hand', 'Upload sheet', 'Leave unlinked'],
            },
          ],
        };
      }
      if (url.includes('/passages')) {
        return {
          passages: [{ passage_id: 'p1', speaker: 'Ava', text: 'Hi', start: '0:01' }],
        };
      }
      return {
        interviews: [
          {
            id: 'iv-1',
            filename: 'solo.txt',
            passage_count: 1,
            passages_index: [{ passage_id: 'p1', speaker: 'Ava', start: '0:01' }],
            speakers: [{ id: 'v1', name: 'Ava', role: 'participant' }],
          },
        ],
        themes: [],
        count_label: '1 of 1 interviews',
        segment_values: { 'Age band': [] },
        edge_failures: [matchCard],
      };
    });

    render(<InterviewsScreen projectId="proj-c96-once" />);
    expect(await screen.findByTestId('edge-state-no_survey_match')).toBeTruthy();
    expect(screen.getAllByText(/No survey respondents matched these 6 people/i)).toHaveLength(1);
    expect(screen.queryByTestId('interview-edge-failures')).toBeNull();
    expect(screen.getByTestId('interviews-edge-states')).toBeTruthy();
  });
});

describe('InterviewsScreen transcript passages (TEN-302 C29)', () => {
  beforeEach(() => {
    flowJson.mockReset();
    flowFetch.mockReset();
  });

  it('loads every turn from the bulk passages route with text visible', async () => {
    const bulkPassages = [
      {
        passage_id: 't1',
        speaker: 'Host',
        start: '0:01',
        text: 'Opening question here',
        text_en: 'Opening in English here',
        section_index: 1,
        section_title: 'Warm up',
      },
      {
        passage_id: 't2',
        speaker: 'Guest',
        start: '0:02',
        text: 'Answer about concept check',
        text_en: 'Answer about the concept in English',
        section_index: 3,
        section_title: 'Concept check',
      },
      {
        passage_id: 't3',
        speaker: 'Host',
        start: '0:03',
        text: 'Follow-up stays visible',
        text_en: 'Follow-up stays visible in English',
      },
      {
        passage_id: 't4',
        speaker: 'Guest',
        start: '0:04',
        text: 'Encore une reponse',
        text_en: 'One more reply stays on screen',
      },
      {
        passage_id: 't5',
        speaker: 'Host',
        start: '0:05',
        text: 'Derniere question',
        text_en: 'Last question stays on screen',
      },
      {
        passage_id: 't6',
        speaker: 'Guest',
        start: '0:06',
        text: 'Cloture',
        text_en: 'Closing line stays on screen',
      },
      {
        passage_id: 't7',
        speaker: 'Host',
        start: '0:07',
        text: 'Merci',
        text_en: 'Thanks stays on screen',
      },
      {
        passage_id: 't8',
        speaker: 'Guest',
        start: '0:08',
        text: 'Au revoir',
        text_en: 'Goodbye stays on screen',
      },
    ];
    flowJson.mockImplementation(async (path: string) => {
      const url = String(path);
      if (/\/interviews\/[^/]+\/passages\/[^/]+/.test(url)) {
        const pid = url.split('/passages/')[1];
        const row = bulkPassages.find(item => item.passage_id === pid) || bulkPassages[0];
        return { passage: row };
      }
      if (/\/interviews\/[^/]+\/passages$/.test(url)) {
        return { passages: bulkPassages, count: bulkPassages.length };
      }
      if (url.includes('/interviews') && !url.includes('/passages')) {
        return {
          interviews: [
            {
              id: 'iv-fr',
              filename: 'session_fr.docx',
              language: 'fr',
              passage_count: 8,
              passages_index: bulkPassages.map(row => ({
                passage_id: row.passage_id,
                speaker: row.speaker,
                start: row.start,
              })),
              speakers: [
                { id: 'v1', name: 'Host', role: 'interviewer' },
                { id: 'v2', name: 'Guest', role: 'participant' },
              ],
            },
          ],
          themes: [],
          count_label: '1 of 1 interviews',
          segment_values: { 'Age band': [] },
        };
      }
      return {};
    });

    render(<InterviewsScreen projectId="proj-c29" />);
    expect(await screen.findByTestId('interviews-side-by-side')).toBeTruthy();
    // QA 13 Dec 17:32: all turns render as rows (not summary-only).
    expect(screen.getAllByTestId(/transcript-row-/)).toHaveLength(8);
    expect(screen.getAllByText('Opening question here').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Answer about concept check').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Follow-up stays visible').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Goodbye stays on screen').length).toBeGreaterThan(0);
    expect(screen.queryByText('Passage text is not stored on this index.')).toBeNull();
    expect(screen.getAllByTestId('passage-guide-section').length).toBeGreaterThan(0);
    expect(screen.getByText('3 · Concept check')).toBeInTheDocument();
    const row = screen.getByTestId('transcript-row-t1');
    expect(row.className.split(/\s+/)).toEqual(
      expect.arrayContaining(['grid', 'whitespace-normal'])
    );
    expect(row.className.split(/\s+/)).not.toContain('inline-flex');
  });

  it('English interview does not offer Side by side / machine translated (QA 13 Dec)', async () => {
    const bulkPassages = [
      {
        passage_id: 'e1',
        speaker: 'Host',
        start: '0:01',
        text: 'Opening in English only',
        text_en: 'Opening in English only',
        section_index: 1,
        section_title: 'Warm up',
      },
      {
        passage_id: 'e2',
        speaker: 'Guest',
        start: '0:02',
        text: 'Answer stays single column',
        text_en: 'Answer stays single column',
        section_index: 2,
        section_title: 'Bills',
      },
    ];
    flowJson.mockImplementation(async (path: string) => {
      const url = String(path);
      if (/\/interviews\/[^/]+\/passages\/[^/]+/.test(url)) {
        const pid = url.split('/passages/')[1];
        const row = bulkPassages.find(item => item.passage_id === pid) || bulkPassages[0];
        return { passage: row };
      }
      if (/\/interviews\/[^/]+\/passages$/.test(url)) {
        return { passages: bulkPassages, count: bulkPassages.length };
      }
      if (url.includes('/interviews') && !url.includes('/passages')) {
        return {
          interviews: [
            {
              id: 'iv-en',
              filename: 'session_en.txt',
              language: 'en',
              passage_count: 2,
              passages_index: [
                { passage_id: 'e1', speaker: 'Host', start: '0:01' },
                { passage_id: 'e2', speaker: 'Guest', start: '0:02' },
              ],
              speakers: [
                { id: 'v1', name: 'Host', role: 'interviewer' },
                { id: 'v2', name: 'Guest', role: 'participant' },
              ],
            },
          ],
          themes: [],
          count_label: '1 of 1 interviews',
          segment_values: { 'Age band': [] },
        };
      }
      return {};
    });

    render(<InterviewsScreen projectId="proj-c29-en" />);
    expect(await screen.findByText('Opening in English only')).toBeTruthy();
    expect(screen.queryByTestId('interviews-side-by-side')).toBeNull();
    expect(screen.queryByText('English · machine translated')).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Side by side' })).toBeNull();
    expect(screen.getAllByTestId('passage-guide-section').length).toBeGreaterThan(0);
    expect(screen.getByText('1 · Warm up')).toBeInTheDocument();
  });
});

describe('InterviewsScreen Transcript tools (TEN-301 C85)', () => {
  beforeEach(() => {
    flowJson.mockReset();
    flowFetch.mockReset();
  });

  it('opens the M4 Transcript tools panel from Interviews', async () => {
    flowJson.mockImplementation(async (path: string) => {
      if (String(path).includes('transcript-actions')) {
        return {
          file_label: 'young',
          has_baseline: true,
          reset_hint: 'undoes translation, speaker labels and annotations',
          retranscribe_warning: null,
          duplicate_merge_count: 0,
          ambiguous_names: [],
        };
      }
      if (String(path).includes('/passages/') || /\/passages$/.test(String(path))) {
        if (String(path).endsWith('/passages') || /\/passages$/.test(String(path))) {
          return {
            passages: [{ passage_id: 'p1', speaker: 'Ava', text: 'Hello', start: '0:01' }],
          };
        }
        return { passage: { passage_id: 'p1', speaker: 'Ava', text: 'Hello', start: '0:01' } };
      }
      return {
        interviews: [
          {
            id: 'iv-1',
            filename: 'young.txt',
            passage_count: 1,
            passages_index: [{ passage_id: 'p1', speaker: 'Ava', start: '0:01' }],
            speakers: [{ id: 'v1', name: 'Ava', role: 'participant' }],
          },
        ],
        themes: [],
        count_label: '1 of 1 interviews',
        segment_values: { 'Age band': [] },
      };
    });

    render(<InterviewsScreen projectId="proj-c85" />);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Transcript tools' })).toBeInTheDocument()
    );
    fireEvent.click(screen.getByRole('button', { name: 'Transcript tools' }));
    expect(
      await screen.findByRole('heading', { name: 'Find and replace across transcripts' })
    ).toBeInTheDocument();
    expect(screen.getByText(/Transcript actions · young/)).toBeInTheDocument();
  });
});

describe('InterviewsScreen Upload sheet (TEN-301 C4)', () => {
  beforeEach(() => {
    flowJson.mockReset();
    flowFetch.mockReset();
  });

  it('Upload sheet opens a file picker and posts survey-link-from-sheet (not Check speakers)', async () => {
    flowJson.mockImplementation(async (path: string) => {
      if (String(path).includes('/passages/')) {
        return { passage: { passage_id: 'p1', speaker: 'Pat', text: 'Hi', start: '0:01' } };
      }
      if (String(path).includes('/edge-states')) {
        return {
          heading: 'When things go wrong',
          edge_states: [
            {
              kind: 'no_survey_match',
              severity: 'warn',
              title: 'No survey respondents matched these 2 people',
              body: 'No IDs or emails in the files. Link them by hand, or upload a sheet of name → respondent ID.',
              unmatched_count: 2,
              actions: ['Link by hand', 'Upload sheet', 'Leave unlinked'],
            },
          ],
        };
      }
      return {
        interviews: [
          {
            id: 'iv-1',
            filename: 'solo.txt',
            passage_count: 1,
            passages_index: [{ passage_id: 'p1', speaker: 'Pat', start: '0:01' }],
            speakers: [{ id: 'v1', name: 'Pat', role: 'participant' }],
          },
        ],
        themes: [],
        count_label: '1 of 1 interviews',
        segment_values: { 'Age band': [] },
        edge_failures: [],
      };
    });
    flowFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ linked_count: 2, message: 'Linked 2 participants.' }),
    });

    render(<InterviewsScreen projectId="proj-sheet-screen" />);
    expect(await screen.findByRole('button', { name: 'Upload sheet' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Upload sheet' }));
    expect(screen.queryByText(/Check who/i)).toBeNull();
    const sheetInput = screen.getByTestId('survey-link-sheet-input') as HTMLInputElement;
    fireEvent.change(sheetInput, {
      target: {
        files: [new File(['Name,Respondent ID\nPat,201\n'], 'links.csv', { type: 'text/csv' })],
      },
    });
    await waitFor(() => {
      expect(flowFetch).toHaveBeenCalledWith(
        '/api/projects/proj-sheet-screen/interviews/survey-link-from-sheet',
        expect.objectContaining({ method: 'POST' })
      );
    });
  });
});
