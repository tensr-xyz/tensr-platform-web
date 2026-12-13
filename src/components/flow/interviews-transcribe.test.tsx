/**
 * @jest-environment jsdom
 */
import { render, screen } from '@testing-library/react';
import {
  LanguageToggle,
  SideBySidePassages,
  TranscriptionProgressBar,
  isEnglishLanguageCode,
  isMediaFilename,
  isTranscriptFilename,
  languageLabel,
  offersMachineTranslation,
  passageSectionLabel,
  progressHeadline,
} from './interviews-transcribe';

describe('TEN-302 C5 interviews transcribe UI', () => {
  it('accepts media and transcript filenames', () => {
    expect(isMediaFilename('clip.MP4')).toBe(true);
    expect(isMediaFilename('take.wav')).toBe(true);
    expect(isMediaFilename('notes.txt')).toBe(false);
    expect(isTranscriptFilename('notes.docx')).toBe(true);
    expect(isTranscriptFilename('clip.mp4')).toBe(false);
  });

  it('labels languages for the toggle without fixture-specific names', () => {
    expect(languageLabel('fr')).toBe('French');
    expect(languageLabel('en')).toBe('English');
    expect(languageLabel('und')).toBe('Original');
  });

  it('renders progress bar with EU region and percent (check: I5 progress)', () => {
    render(
      <TranscriptionProgressBar
        progress={{
          status: 'running',
          phase: 'transcribe',
          progress_pct: 62,
          region: 'EU',
          speakers_found: 2,
          message: 'Labelling speakers',
          stages: [
            { id: 'uploaded', label: 'Uploaded', done: true },
            { id: 'transcribe', label: 'Transcribe', done: false },
            { id: 'translate', label: 'Translate to English', done: false },
          ],
        }}
      />
    );
    expect(screen.getByTestId('interviews-tx-progress')).toBeInTheDocument();
    expect(
      progressHeadline({
        status: 'running',
        phase: 'transcribe',
        progress_pct: 62,
        region: 'EU',
        speakers_found: 2,
      })
    ).toContain('62%');
    expect(screen.getByText(/EU region/)).toBeInTheDocument();
    expect(screen.getByText(/Transcribe/)).toBeInTheDocument();
  });

  it('shows a failed transcription instead of hiding the progress bar (C5)', () => {
    render(
      <TranscriptionProgressBar
        progress={{
          status: 'failed',
          phase: 'failed',
          progress_pct: 100,
          region: 'EU',
          message: 'No expected transcript',
        }}
      />
    );
    expect(screen.getByTestId('interviews-tx-progress')).toBeInTheDocument();
    expect(progressHeadline({ status: 'failed', region: 'EU' })).toMatch(/failed/i);
    expect(screen.getByText(/Transcription failed/)).toBeInTheDocument();
  });

  it('renders side-by-side original and English columns', () => {
    render(
      <SideBySidePassages
        language="fr"
        mode="side_by_side"
        activeId="p2"
        onSelect={() => undefined}
        passages={[
          {
            passage_id: 'p1',
            speaker: 'Host',
            start: '00:01',
            text: 'Original one',
            text_en: 'English one',
          },
          {
            passage_id: 'p2',
            speaker: 'Guest',
            start: '00:02',
            text: 'Original two',
            text_en: 'English two',
          },
        ]}
      />
    );
    expect(screen.getByTestId('interviews-side-by-side')).toBeInTheDocument();
    expect(screen.getByText('Original · French')).toBeInTheDocument();
    expect(screen.getByText('English · machine translated')).toBeInTheDocument();
    expect(screen.getByText('Original one')).toBeInTheDocument();
    expect(screen.getByText('English two')).toBeInTheDocument();
  });

  it('TEN-302 C29: never shows speaker-only blank rows when text is missing', () => {
    render(
      <SideBySidePassages
        language="fr"
        mode="side_by_side"
        activeId="p1"
        onSelect={() => undefined}
        passages={[
          { passage_id: 'p1', speaker: 'Host', start: '00:01', text: '', text_en: '' },
          {
            passage_id: 'p2',
            speaker: 'Guest',
            start: '00:02',
            text: 'Has body text',
            text_en: 'Has English',
          },
        ]}
      />
    );
    expect(screen.getAllByText('Passage text is not stored on this index.').length).toBeGreaterThan(
      0
    );
    expect(screen.getByText('Has body text')).toBeInTheDocument();
  });

  it('language toggle exposes three modes', () => {
    const onChange = jest.fn();
    render(<LanguageToggle language="fr" mode="side_by_side" onChange={onChange} />);
    expect(screen.getByRole('tab', { name: 'French' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Side by side' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(screen.getByRole('tab', { name: 'English' })).toBeInTheDocument();
  });
});

describe('TEN-302 C29 side-by-side contract (QA 13 Dec)', () => {
  it.each([
    ['en', true],
    ['eng', true],
    ['english', true],
    ['EN', true],
    ['fr', false],
    ['es', false],
    ['und', false],
    ['', false],
  ] as const)('isEnglishLanguageCode(%s) → %s', (code, expectEn) => {
    expect(isEnglishLanguageCode(code)).toBe(expectEn);
  });

  it.each([
    {
      name: 'english interview with mirrored text_en',
      language: 'en',
      passages: [{ text: 'Hello', text_en: 'Hello' }],
      expectOffer: false,
    },
    {
      name: 'english code eng',
      language: 'eng',
      passages: [{ text: 'Hi', text_en: 'Hi' }],
      expectOffer: false,
    },
    {
      name: 'french with distinct english',
      language: 'fr',
      passages: [{ text: 'Bonjour', text_en: 'Hello' }],
      expectOffer: true,
    },
    {
      name: 'spanish before text_en lands',
      language: 'es',
      passages: [{ text: 'Hola', text_en: null }],
      expectOffer: true,
    },
    {
      name: 'unknown lang with identical columns',
      language: '',
      passages: [{ text: 'Same', text_en: 'Same' }],
      expectOffer: false,
    },
  ])('offersMachineTranslation: $name', ({ language, passages, expectOffer }) => {
    expect(offersMachineTranslation(language, passages)).toBe(expectOffer);
  });

  it('does not render machine-translated column when caller keeps English mode', () => {
    // Parent gates with offersMachineTranslation; this asserts the dual chrome
    // is only present when mode is side_by_side for a non-English source.
    render(
      <SideBySidePassages
        language="en"
        mode="original"
        activeId="p1"
        onSelect={() => undefined}
        passages={[
          {
            passage_id: 'p1',
            speaker: 'Host',
            start: '00:01',
            text: 'English original turn',
            text_en: 'English original turn',
          },
        ]}
      />
    );
    expect(screen.queryByTestId('interviews-side-by-side')).toBeNull();
    expect(screen.queryByText('English · machine translated')).toBeNull();
    expect(screen.getByTestId('interviews-transcript-view')).toBeInTheDocument();
  });

  it('aligns original and translation in one grid row without horizontal overflow', () => {
    const { container } = render(
      <div style={{ width: 480 }}>
        <SideBySidePassages
          language="fr"
          mode="side_by_side"
          activeId="p1"
          onSelect={() => undefined}
          passages={[
            {
              passage_id: 'p1',
              speaker: 'Host',
              start: '00:01',
              text: 'Texte original assez long pour forcer le retour.',
              text_en: 'A fairly long English translation that must stay in column.',
              section_index: 2,
              section_title: 'Bills and meters',
            },
            {
              passage_id: 'p2',
              speaker: 'Guest',
              start: '00:02',
              text: 'Deux',
              text_en: 'Two',
              section_index: 2,
              section_title: 'Bills and meters',
            },
          ]}
        />
      </div>
    );
    const root = screen.getByTestId('interviews-side-by-side');
    // jsdom does not apply stylesheet display:grid; assert Tailwind overrides
    // beat atom Button inline-flex / whitespace-nowrap (QA 13 Dec French).
    const row = screen.getByTestId('transcript-row-p1');
    expect(row.className).toContain('interviews-side-by-side-row');
    expect(row.className.split(/\s+/)).toEqual(
      expect.arrayContaining(['grid', 'whitespace-normal'])
    );
    expect(row.className.split(/\s+/)).not.toContain('inline-flex');
    expect(row.className.split(/\s+/)).not.toContain('whitespace-nowrap');
    expect(row.children).toHaveLength(4);
    // Same row: time, original col, gap, english col — not stacked.
    expect(row.querySelectorAll('.interviews-sbs-col')).toHaveLength(2);
    expect(row.querySelector('.interviews-sbs-gap')).toBeTruthy();
    expect(root.scrollWidth).toBeLessThanOrEqual(Math.max(root.clientWidth, 1) + 1);
    expect(screen.getAllByTestId('passage-guide-section').length).toBeGreaterThan(0);
    expect(passageSectionLabel({ section_index: 2, section_title: 'Bills and meters' })).toBe(
      '2 · Bills and meters'
    );
    expect(container.querySelector('.interviews-sbs-note-banner')).toBeTruthy();
  });

  it('shows guide section label on single-column turns', () => {
    render(
      <SideBySidePassages
        language="en"
        mode="original"
        activeId="p1"
        onSelect={() => undefined}
        passages={[
          {
            passage_id: 'p1',
            speaker: 'Host',
            start: '00:01',
            text: 'Warm-up chatter',
            section_index: 1,
            section_title: 'Warm up',
          },
          {
            passage_id: 'p2',
            speaker: 'Guest',
            start: '00:02',
            text: 'No section on this turn',
          },
        ]}
      />
    );
    expect(screen.getByText('1 · Warm up')).toBeInTheDocument();
    expect(screen.getAllByTestId('passage-guide-section')).toHaveLength(1);
  });
});
