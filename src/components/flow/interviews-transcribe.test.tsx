/**
 * @jest-environment jsdom
 */
import { render, screen } from '@testing-library/react';
import {
  LanguageToggle,
  SideBySidePassages,
  TranscriptionProgressBar,
  isMediaFilename,
  isTranscriptFilename,
  languageLabel,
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
