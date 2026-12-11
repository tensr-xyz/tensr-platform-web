/**
 * @jest-environment jsdom
 */
import { render, screen } from '@testing-library/react';
import {
  IMPORT_FORMATS_NOTE,
  ImportFormatsPanel,
  importFormatReadStatus,
  importFormatStyleLabel,
  importFormatTone,
} from './import-formats-panel';

describe('ImportFormatsPanel (TEN-301 C64 L2)', () => {
  it('renders how each file was read with styles and reliability tones', () => {
    render(
      <ImportFormatsPanel
        rows={[
          {
            id: '1',
            filename: 'UK05.docx',
            label_style: 'mr',
            label_style_label: 'M: / R: labels',
            read_status: '2 speakers · roles set',
            read_status_tone: 'ok',
          },
          {
            id: '2',
            filename: 'UK06.docx',
            label_style: 'bold_moderator',
            label_style_label: 'Bold moderator, plain participant',
            read_status: '2 speakers · roles set',
            read_status_tone: 'ok',
          },
          {
            id: '3',
            filename: 'Group2.docx',
            label_style: 'no_speaker_ids',
            label_style_label: 'No speaker IDs for participants',
            read_status: 'counted as 1 voice · counts unreliable',
            read_status_tone: 'warn',
            counts_unreliable: true,
          },
        ]}
      />
    );

    expect(screen.getByRole('region', { name: 'How each file was read' })).toBeInTheDocument();
    expect(screen.getByText('How each file was read')).toBeInTheDocument();
    expect(screen.getByText(IMPORT_FORMATS_NOTE)).toBeInTheDocument();
    expect(screen.getByText('UK05.docx')).toBeInTheDocument();
    expect(screen.getByText('M: / R: labels')).toBeInTheDocument();
    expect(screen.getByText('Bold moderator, plain participant')).toBeInTheDocument();
    expect(screen.getByText('No speaker IDs for participants')).toBeInTheDocument();
    expect(screen.getByText('counted as 1 voice · counts unreliable')).toBeInTheDocument();
    const warnRow = screen.getByText('Group2.docx').closest('[data-tone]');
    expect(warnRow).toHaveAttribute('data-tone', 'warn');
  });

  it('helpers cover media and unreliable fallbacks across three shapes', () => {
    expect(importFormatStyleLabel({ id: 'a', media_kind: 'audio' })).toBe('Audio/video recording');
    expect(importFormatStyleLabel({ id: 'b', label_style_label: 'Name: inline' })).toBe(
      'Name: inline'
    );
    expect(importFormatStyleLabel({ id: 'c' })).toBe('Unrecognised labels');

    expect(importFormatTone({ id: '1', counts_unreliable: true })).toBe('warn');
    expect(importFormatTone({ id: '2', read_status_tone: 'ok' })).toBe('ok');
    expect(importFormatReadStatus({ id: '3', counts_unreliable: true })).toMatch(/unreliable/);
  });
});
