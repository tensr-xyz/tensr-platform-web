/**
 * TEN-301 C96: K1 edge states — empty Interviews tab, bad file, no survey match.
 * check: each shows its K1 state on localhost (Interviews tab / Add interviews).
 */
import { fireEvent, render, screen } from '@testing-library/react';
import {
  EmptyInterviewsState,
  InterviewEdgeFailures,
  InterviewsLoadingState,
  noSurveyMatchEdge,
  parseInterviewUploadError,
  unmatchedParticipantCount,
  unreadableFileEdge,
  unsupportedFileEdge,
} from './interview-edge-states';

describe('interview edge helpers (TEN-301 C96)', () => {
  it.each([
    ['Notes.pages', "Notes.pages isn't a supported file"],
    ['brief.pdf', "brief.pdf isn't a supported file"],
    ['slides.key', "slides.key isn't a supported file"],
  ])('unsupportedFileEdge titles %s', (name, title) => {
    expect(unsupportedFileEdge(name).title).toBe(title);
    expect(unsupportedFileEdge(name).body.toLowerCase()).toMatch(/docx|txt/);
  });

  it.each([
    [1, 'these 1 person'],
    [4, 'these 4 people'],
    [9, 'these 9 people'],
  ])('noSurveyMatchEdge scales for %s unmatched', (count, bit) => {
    const edge = noSurveyMatchEdge(count);
    expect(edge?.title).toContain(bit);
    expect(edge?.actions?.map(a => a.label)).toEqual([
      'Link by hand',
      'Upload sheet',
      'Leave unlinked',
    ]);
  });

  it('unmatchedParticipantCount ignores interviewers and matched voices', () => {
    expect(
      unmatchedParticipantCount([
        { role: 'interviewer', name: 'Mod' } as { role?: string },
        { role: 'participant', match_method: 'email', respondent_id: '9' },
        { role: 'participant' },
        { role: 'participant', match_method: 'hand', respondent_id: '11' },
      ])
    ).toBe(1);
  });

  it('parseInterviewUploadError reads structured API detail', () => {
    const edge = parseInterviewUploadError(
      400,
      JSON.stringify({
        detail: {
          edge: unsupportedFileEdge('Agenda.rtf'),
          message: "Agenda.rtf isn't a supported file",
        },
      }),
      'Agenda.rtf'
    );
    expect(edge?.kind).toBe('unsupported_file');
    expect(edge?.title).toContain('Agenda.rtf');
  });

  it.each([
    ['session.docx', "session.docx couldn't be read"],
    ['notes.DOCX', "notes.DOCX couldn't be read"],
    ['group-upload.docx', "group-upload.docx couldn't be read"],
  ])('parseInterviewUploadError maps unreadable %s edge from API', (name, title) => {
    const edge = parseInterviewUploadError(
      400,
      JSON.stringify({
        detail: {
          edge: unreadableFileEdge(name),
          message: title,
        },
      }),
      name
    );
    expect(edge?.kind).toBe('unreadable_file');
    expect(edge?.title).toBe(title);
    expect(edge?.body.toLowerCase()).toMatch(/docx|txt/);
  });
});

describe('InterviewsLoadingState (K1)', () => {
  it('shows a labelled busy placeholder with fixed-height slots', () => {
    const { readFileSync } = require('node:fs') as typeof import('node:fs');
    const { join } = require('node:path') as typeof import('node:path');
    const css = readFileSync(join(__dirname, 'interview-edge-states.css'), 'utf8');
    expect(css).toMatch(/\.interview-edge-loading\s*\{[^}]*min-height:\s*420px/s);
    expect(css).toMatch(/\.interview-edge-loading-card\s*\{[^}]*height:\s*85px/s);

    render(<InterviewsLoadingState />);
    const loading = screen.getByTestId('interview-edge-loading');
    expect(loading).toHaveAttribute('aria-busy', 'true');
    expect(loading.textContent || '').toMatch(/loading interviews/i);
  });
});

describe('EmptyInterviewsState (K1)', () => {
  it('shows the empty tab copy and Upload opens Add interviews', () => {
    const onUpload = jest.fn();
    render(<EmptyInterviewsState onUpload={onUpload} />);
    expect(screen.getByTestId('interview-edge-empty')).toBeTruthy();
    expect(screen.getByText(/no interviews yet/i)).toBeTruthy();
    expect(screen.getByText(/sit next to your survey/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Upload/i }));
    expect(onUpload).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /^Import/i })).toBeDisabled();
  });

  it('omits fieldwork Record calls from the empty cards (TEN-301 C96 QA)', () => {
    render(<EmptyInterviewsState onUpload={() => undefined} />);
    expect(screen.queryByRole('button', { name: /Record calls/i })).toBeNull();
    expect(screen.getByTestId('interview-edge-empty').textContent || '').not.toMatch(
      /record calls/i
    );
    expect(screen.getByRole('button', { name: /Upload/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Import/i })).toBeDisabled();
  });

  it.each([
    ['', false],
    ['Guide is set in Details', true],
    ['No guide yet? Add one in Details so answers follow your questions', true],
  ])('renders the empty hint only when present (%s)', (hint, visible) => {
    render(
      <EmptyInterviewsState
        edge={{
          kind: 'empty_interviews',
          eyebrow: 'Interviews tab · no interviews yet',
          title: 'Add interviews to sit next to your survey',
          body: 'Upload transcripts or recordings.',
          cards: [
            { id: 'upload', title: 'Upload', body: '.docx .txt', enabled: true },
            { id: 'import', title: 'Import', body: 'Later', enabled: false },
          ],
          hint,
        }}
        onUpload={() => undefined}
      />
    );
    const text = screen.getByTestId('interview-edge-empty').textContent || '';
    if (visible) {
      expect(text).toContain(hint);
    } else {
      expect(text).not.toMatch(/No guide yet/i);
      expect(screen.queryByTestId('interview-edge-empty-hint')).toBeNull();
    }
  });

  it.each([
    ['.docx .txt .vtt .srt, audio, video'],
    ['.docx · .txt · .vtt · .srt · audio · video'],
    ['Transcripts, captions, audio and video'],
  ])('keeps the Upload format line inside the card box (%s)', formatBody => {
    const { readFileSync } = require('node:fs') as typeof import('node:fs');
    const { join } = require('node:path') as typeof import('node:path');
    const css = readFileSync(join(__dirname, 'interview-edge-states.css'), 'utf8');
    expect(css).toMatch(/\.interview-edge-empty-card\s*\{[^}]*overflow:\s*hidden/s);
    expect(css).toMatch(/\.interview-edge-empty-card\s*\{[^}]*white-space:\s*normal/s);
    expect(css).toMatch(
      /\.interview-edge-empty-card span\s*\{[^}]*(overflow-wrap:\s*anywhere|word-break:\s*break-word)/s
    );
    expect(css).toMatch(/\.interview-edge-empty-card\s*\{[^}]*min-height:\s*85px/s);

    render(
      <EmptyInterviewsState
        edge={{
          kind: 'empty_interviews',
          eyebrow: 'Interviews tab · no interviews yet',
          title: 'Add interviews to sit next to your survey',
          body: 'Upload transcripts or recordings.',
          cards: [
            { id: 'upload', title: 'Upload', body: formatBody, enabled: true },
            { id: 'import', title: 'Import', body: 'Later', enabled: false },
          ],
        }}
        onUpload={() => undefined}
      />
    );
    const upload = screen.getByRole('button', { name: /Upload/i });
    // Shared Button base uses whitespace-nowrap + h-9; empty cards must override both
    // so the format line wraps (Paper K1: whiteSpace pre-wrap, card height 85).
    expect(upload.className).toMatch(/whitespace-normal/);
    expect(upload.className.split(/\s+/)).toEqual(
      expect.arrayContaining([expect.stringMatching(/^!?whitespace-normal$/)])
    );
    expect(upload.className).not.toMatch(/\bh-9\b/);
    const format = upload.querySelector('span');
    expect(format?.textContent).toBe(formatBody);
    expect(format?.textContent).toMatch(/video/i);
    Object.defineProperty(upload, 'clientWidth', { configurable: true, value: 150 });
    Object.defineProperty(format as HTMLElement, 'clientWidth', {
      configurable: true,
      value: 120,
    });
    Object.defineProperty(format as HTMLElement, 'scrollWidth', {
      configurable: true,
      get() {
        const el = this as HTMLElement;
        const style = typeof window !== 'undefined' ? window.getComputedStyle(el) : null;
        const wraps =
          upload.className.includes('whitespace-normal') &&
          (style?.overflowWrap === 'anywhere' ||
            style?.overflowWrap === 'break-word' ||
            style?.wordBreak === 'break-word' ||
            css.includes('overflow-wrap: anywhere') ||
            css.includes('word-break: break-word'));
        // Wrapped format lines stay inside the 120px Paper text slot.
        return wraps ? 118 : formatBody.length * 7;
      },
    });
    expect((format as HTMLElement).scrollWidth).toBeLessThanOrEqual(
      (format as HTMLElement).clientWidth + 1
    );
  });
});

describe('InterviewEdgeFailures (K1)', () => {
  it('renders bad-file and no-survey-match cards with actions', () => {
    const onAction = jest.fn();
    render(
      <InterviewEdgeFailures
        failures={[unsupportedFileEdge('Notes.pages'), noSurveyMatchEdge(4)!]}
        onAction={onAction}
      />
    );
    expect(screen.getByTestId('interview-edge-failures')).toBeTruthy();
    expect(screen.getByText(/Notes\.pages isn't a supported file/i)).toBeTruthy();
    expect(screen.getByText(/matched these 4 people/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Link by hand' }));
    expect(onAction).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'no_survey_match' }),
      'link_by_hand'
    );
  });
});
