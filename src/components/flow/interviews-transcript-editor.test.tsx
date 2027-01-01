/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  InterviewsTranscriptEditor,
  activePassageAt,
  correctionKindLabel,
  formatPlayhead,
  parseClock,
  renderQualityHtml,
} from './interviews-transcript-editor';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(),
  flowFetch: jest.fn(),
}));

jest.mock('@/lib/save-blob', () => ({
  saveBlobFile: jest.fn(),
}));

import { flowJson } from '@/lib/flow-api';
import { saveBlobFile } from '@/lib/save-blob';

const mockedFlowJson = flowJson as jest.MockedFunction<typeof flowJson>;
const mockedSave = saveBlobFile as jest.MockedFunction<typeof saveBlobFile>;

const passages = [
  {
    passage_id: 'p1',
    speaker: 'Sarah · Researcher',
    start: '00:21:52',
    end: '00:22:16',
    text: 'And what happened the last time you switched?',
  },
  {
    passage_id: 'p2',
    speaker: 'Tom · Participant',
    start: '00:22:17',
    end: '00:22:48',
    text: 'I’d switch if it was simple. And the octopus app said something different.',
  },
  {
    passage_id: 'p3',
    speaker: 'Sarah · Researcher',
    start: '00:22:49',
    end: '00:23:01',
    text: 'Would a fixed price change that?',
  },
];

describe('TEN-302 C29 transcript editor (J11)', () => {
  beforeEach(() => {
    mockedFlowJson.mockReset();
    mockedSave.mockReset();
    mockedFlowJson.mockImplementation(async (path: string, init?: RequestInit) => {
      if (String(path).endsWith('/editor') && (!init || !init.method || init.method === 'GET')) {
        return {
          codes: [
            { passage_id: 'p1', code: 'A', text_hash: 'h1' },
            { passage_id: 'p2', code: 'B', text_hash: 'h2' },
            { passage_id: 'p3', code: 'C', text_hash: 'h3' },
          ],
          highlights: [
            {
              id: 'hl1',
              passage_id: 'p2',
              quote: 'three weeks',
              note: 'use in the switching-pain slide',
              author: 'Sam',
            },
          ],
          scrub: {
            duration_seconds: 2284,
            segments: [
              {
                title: '1 Warm up',
                start_frac: 0,
                end_frac: 0.2,
                start_seconds: 0,
                passage_ids: ['p1'],
              },
              {
                title: '2 Bills',
                start_frac: 0.2,
                end_frac: 0.5,
                start_seconds: 1300,
                passage_ids: ['p2'],
              },
              {
                title: '3 Concepts',
                start_frac: 0.5,
                end_frac: 1,
                start_seconds: 1600,
                passage_ids: ['p3'],
              },
            ],
          },
          speakers: ['Sarah · Researcher', 'Tom · Participant'],
        };
      }
      if (String(path).endsWith('/edits') && init?.method === 'PATCH') {
        return {
          message: '1 passage text fixed · codes on edited passages re-checked, others untouched',
          rechecked_passage_ids: ['p2'],
          untouched_passage_ids: ['p1', 'p3'],
        };
      }
      if (String(path).endsWith('/highlights') && init?.method === 'POST') {
        return { highlight: { id: 'n1', quote: 'x', note: 'y' } };
      }
      if (String(path).endsWith('/quality') && (!init || !init.method || init.method === 'GET')) {
        return {
          low_confidence_words: [{ text: 'brnd', confidence: 0.4, passage_id: 'p2' }],
          low_confidence_count: 1,
          corrections: [],
          correction_count: 0,
          keyterms: ['BrandX'],
          legend: {
            low_confidence: 'Underlined = low confidence, check it',
            corrected: 'Green = fixed by the correction pass, see log',
          },
        };
      }
      return {};
    });
  });

  it('formats playhead clocks for three shapes', () => {
    expect(formatPlayhead(0)).toBe('0:00');
    expect(formatPlayhead(22 * 60 + 17)).toBe('22:17');
    expect(formatPlayhead(1 * 3600 + 5 * 60 + 4)).toBe('1:05:04');
    expect(parseClock('00:22:17')).toBe(22 * 60 + 17);
    expect(parseClock('22:17')).toBe(22 * 60 + 17);
  });

  it('jumps to the active speaker at the playhead', () => {
    const hit = activePassageAt(passages, 22 * 60 + 20);
    expect(hit?.passage_id).toBe('p2');
    expect(hit?.speaker).toContain('Tom');
  });

  it('shows scrub bar by guide section, hover play, and highlights', async () => {
    render(
      <InterviewsTranscriptEditor
        projectId="proj-1"
        interviewId="iv-1"
        title="P05 · Tom, 44"
        language="English"
        passages={passages}
      />
    );
    await waitFor(() => {
      expect(screen.getByTestId('tx-editor-scrub')).toBeInTheDocument();
    });
    expect(screen.getByText('1 Warm up')).toBeInTheDocument();
    expect(screen.getByText('2 Bills')).toBeInTheDocument();
    expect(screen.getByTestId('tx-editor-highlights')).toHaveTextContent(/switching-pain/);
    fireEvent.mouseEnter(screen.getByTestId('tx-turn-p2'));
    expect(screen.getByTestId('tx-turn-p2')).toHaveAttribute('data-active', 'true');
    expect(screen.getByTestId('tx-turn-p2')).toHaveTextContent(/▶ play/);
  });

  it('saves a text fix through the edits route and shows recheck copy', async () => {
    render(
      <InterviewsTranscriptEditor
        projectId="proj-1"
        interviewId="iv-1"
        title="Session"
        passages={passages}
      />
    );
    await waitFor(() => expect(screen.getByTestId('transcript-editor')).toBeInTheDocument());
    const area = screen.getByLabelText(/Passage text 00:22:17/);
    fireEvent.change(area, {
      target: {
        value: 'I’d switch if it was simple. And the Octopus app said something different.',
      },
    });
    expect(screen.getByTestId('tx-editor-save')).not.toBeDisabled();
    fireEvent.click(screen.getByTestId('tx-editor-save'));
    await waitFor(() => {
      expect(mockedFlowJson).toHaveBeenCalledWith(
        '/api/projects/proj-1/interviews/iv-1/edits',
        expect.objectContaining({ method: 'PATCH' })
      );
    });
    const call = mockedFlowJson.mock.calls.find(row => String(row[0]).endsWith('/edits'));
    const body = JSON.parse(String((call?.[1] as RequestInit)?.body || '{}'));
    expect(body.text_edits).toHaveLength(1);
    expect(body.text_edits[0].passage_id).toBe('p2');
    expect(body.text_edits[0].text).toContain('Octopus');
    await waitFor(() => {
      expect(screen.getByTestId('tx-editor-message')).toHaveTextContent(/others untouched/i);
    });
  });

  it('shows Speaking now chip that jumps to the active turn', async () => {
    render(
      <InterviewsTranscriptEditor
        projectId="proj-1"
        interviewId="iv-1"
        title="Session"
        passages={passages}
      />
    );
    await waitFor(() => expect(screen.getByTestId('tx-editor-scrub')).toBeInTheDocument());
    fireEvent.click(screen.getByTitle('2 Bills'));
    await waitFor(() => {
      expect(screen.getByTestId('tx-editor-active-speaker')).toHaveTextContent(/Tom/);
    });
    fireEvent.click(screen.getByTestId('tx-editor-active-speaker'));
    expect(screen.getByTestId('tx-turn-p2')).toHaveAttribute('data-active', 'true');
  });
});

describe('TEN-302 C63 transcript quality (L2)', () => {
  beforeEach(() => {
    mockedFlowJson.mockReset();
    mockedSave.mockReset();
    mockedFlowJson.mockImplementation(async (path: string, init?: RequestInit) => {
      if (String(path).endsWith('/editor')) {
        return { highlights: [], scrub: { segments: [] } };
      }
      if (String(path).endsWith('/quality') && (!init || !init.method || init.method === 'GET')) {
        return {
          low_confidence_words: [
            { text: 'brnd', confidence: 0.3, passage_id: 'p2' },
            { text: 'noize', confidence: 0.2, passage_id: 'p2' },
          ],
          low_confidence_count: 2,
          corrections: [
            {
              id: 'c1',
              kind: 'keyterm',
              before: 'north gate',
              after: 'Northgate',
              passage_id: 'p2',
              clock: '08:19',
              undone: false,
            },
            {
              id: 'c2',
              kind: 'acronym',
              before: 'kilo watt hours',
              after: 'kWh',
              passage_id: 'p2',
              clock: '08:19',
              undone: false,
            },
          ],
          correction_count: 2,
          keyterms: ['Northgate', 'kWh'],
        };
      }
      if (String(path).endsWith('/quality/correct') && init?.method === 'POST') {
        return {
          corrections: [
            {
              id: 'c9',
              kind: 'keyterm',
              before: 'mega brand',
              after: 'MegaBrand',
              passage_id: 'p2',
              undone: false,
            },
          ],
          correction_count: 1,
          message: '1 correction logged',
        };
      }
      if (String(path).endsWith('/quality/undo') && init?.method === 'POST') {
        return {
          restored: 'north gate',
          quality: {
            low_confidence_words: [],
            corrections: [
              {
                id: 'c1',
                kind: 'keyterm',
                before: 'north gate',
                after: 'Northgate',
                undone: true,
              },
            ],
            correction_count: 0,
          },
        };
      }
      return {};
    });
  });

  it('marks low-confidence and corrected spans in three synthetic wordings', () => {
    expect(correctionKindLabel('keyterm')).toBe('keyterm');
    expect(correctionKindLabel('acronym')).toBe('acronym');
    expect(correctionKindLabel('repeated')).toBe('repeated text');
    const a = renderQualityHtml('The brnd works well', {
      lowWords: ['brnd'],
      fixedPhrases: [],
    });
    expect(a).toContain('tx-low-conf');
    expect(a).toContain('brnd');
    const b = renderQualityHtml('Northgate is ready', {
      lowWords: [],
      fixedPhrases: ['Northgate'],
    });
    expect(b).toContain('tx-fixed');
    const c = renderQualityHtml('Alpha and beta', { lowWords: ['Alpha'], fixedPhrases: ['beta'] });
    expect(c).toContain('tx-low-conf');
    expect(c).toContain('tx-fixed');
  });

  it('shows words-to-check, correction log, and undo restores via quality routes', async () => {
    render(
      <InterviewsTranscriptEditor
        projectId="proj-1"
        interviewId="iv-q"
        title="FR03"
        passages={passages}
      />
    );
    await waitFor(() => expect(screen.getByTestId('tx-correction-log')).toBeInTheDocument());
    expect(screen.getByTestId('tx-words-to-check')).toHaveTextContent(/2 words to check/);
    expect(screen.getByTestId('tx-correction-log')).toHaveTextContent(/north gate/);
    expect(screen.getByTestId('tx-correction-log')).toHaveTextContent(/kWh/);
    expect(screen.getByTestId('tx-quality-legend')).toHaveTextContent(/low confidence/i);
    fireEvent.click(screen.getByTestId('tx-run-correction'));
    await waitFor(() => {
      expect(mockedFlowJson).toHaveBeenCalledWith(
        '/api/projects/proj-1/interviews/iv-q/quality/correct',
        expect.objectContaining({ method: 'POST' })
      );
    });
    fireEvent.click(screen.getAllByText('Undo')[0]!);
    await waitFor(() => {
      expect(mockedFlowJson).toHaveBeenCalledWith(
        '/api/projects/proj-1/interviews/iv-q/quality/undo',
        expect.objectContaining({ method: 'POST' })
      );
    });
    await waitFor(() => {
      expect(screen.getByTestId('tx-editor-message')).toHaveTextContent(/restored/i);
    });
  });
});

describe('TEN-302 C30 transcript exports (J11)', () => {
  beforeEach(() => {
    mockedFlowJson.mockReset();
    mockedSave.mockReset();
    mockedFlowJson.mockImplementation(async (path: string) => {
      if (String(path).endsWith('/editor')) {
        return { highlights: [], scrub: { segments: [] } };
      }
      if (String(path).endsWith('/quality')) {
        return { low_confidence_words: [], corrections: [], correction_count: 0 };
      }
      if (String(path).includes('/export/') || String(path).includes('/jobs/')) {
        return {
          job_id: 'job-export',
          status: 'complete',
          download_url: 'https://files.test/export',
          filename: 'export.bin',
        };
      }
      return {};
    });
    Object.assign(navigator, {
      clipboard: { writeText: jest.fn(async () => undefined) },
    });
    Object.assign(global, {
      fetch: jest.fn(async () => ({
        ok: true,
        blob: async () => new Blob(['file-bytes']),
        text: async () => '00:22:17  Tom: Hello\n',
      })),
    });
  });

  it('shows Word, Summary, Copy and zip export actions from the editor', async () => {
    render(
      <InterviewsTranscriptEditor
        projectId="proj-1"
        interviewId="iv-1"
        title="P05 · Tom"
        passages={passages}
      />
    );
    await waitFor(() => expect(screen.getByTestId('tx-editor-export')).toBeInTheDocument());
    expect(screen.getByText('Word with timestamps')).toBeInTheDocument();
    expect(screen.getByText('Summary')).toBeInTheDocument();
    expect(screen.getByText('Copy')).toBeInTheDocument();
    expect(screen.getByTestId('tx-editor-export-zip')).toHaveTextContent(
      /All files · zip, every language/
    );
  });

  it('downloads Word with timestamps through the export/docx route', async () => {
    render(
      <InterviewsTranscriptEditor
        projectId="proj-1"
        interviewId="iv-9"
        title="Session"
        passages={passages}
      />
    );
    await waitFor(() => expect(screen.getByText('Word with timestamps')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Word with timestamps'));
    await waitFor(() => {
      expect(mockedFlowJson).toHaveBeenCalledWith(
        '/api/projects/proj-1/interviews/iv-9/export/docx'
      );
    });
    await waitFor(() => expect(mockedSave).toHaveBeenCalled());
  });

  it('copies plain transcript text via export/copy', async () => {
    render(
      <InterviewsTranscriptEditor
        projectId="proj-1"
        interviewId="iv-2"
        title="Session"
        passages={passages}
      />
    );
    await waitFor(() => expect(screen.getByText('Copy')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Copy'));
    await waitFor(() => {
      expect(mockedFlowJson).toHaveBeenCalledWith(
        '/api/projects/proj-1/interviews/iv-2/export/copy'
      );
    });
    await waitFor(() => {
      expect(screen.getByTestId('tx-editor-message')).toHaveTextContent(/clipboard/i);
    });
  });

  it('shows an export error when the Word job fails', async () => {
    mockedFlowJson.mockImplementation(async (path: string) => {
      if (String(path).includes('/export/docx')) {
        return { job_id: 'job-bad', status: 'failed', error: 'Word export failed.' };
      }
      if (String(path).endsWith('/editor'))
        return { codes: [], highlights: [], scrub: { segments: [] } };
      if (String(path).endsWith('/quality')) return { low_confidence_words: [], corrections: [] };
      return {};
    });
    render(
      <InterviewsTranscriptEditor
        projectId="proj-1"
        interviewId="iv-err"
        title="Session"
        passages={passages}
      />
    );
    await waitFor(() => expect(screen.getByText('Word with timestamps')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Word with timestamps'));
    await waitFor(() => {
      expect(screen.getByText(/Word export failed/)).toBeInTheDocument();
    });
  });

  it('downloads the every-language zip from the editor', async () => {
    render(
      <InterviewsTranscriptEditor
        projectId="proj-1"
        interviewId="iv-3"
        title="French session"
        passages={passages}
      />
    );
    await waitFor(() => expect(screen.getByTestId('tx-editor-export-zip')).toBeInTheDocument());
    fireEvent.click(screen.getByTestId('tx-editor-export-zip'));
    await waitFor(() => {
      expect(mockedFlowJson).toHaveBeenCalledWith(
        '/api/projects/proj-1/interviews/iv-3/export/zip'
      );
    });
    await waitFor(() => expect(mockedSave).toHaveBeenCalled());
  });
});
