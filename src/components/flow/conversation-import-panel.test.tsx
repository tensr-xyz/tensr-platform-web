/**
 * TEN-301 C74: L8 Conversation import panel (sheet cards + Import).
 * Named by the criterion artboard / check path: Sources → Add interviews →
 * conversation spreadsheet preview.
 */
import { fireEvent, render, screen } from '@testing-library/react';
import {
  ConversationImportPanel,
  conversationImportLabel,
  isConversationExportName,
  readyConversationSheets,
} from './conversation-import-panel';

describe('ConversationImportPanel (TEN-301 C74)', () => {
  it.each([
    ['wave.xlsx', true],
    ['remesh.CSV', true],
    ['notes.tsv', true],
    ['clip.txt', false],
    ['take.mp4', false],
  ])('conversation export name %s → %s', (name, expected) => {
    expect(isConversationExportName(name)).toBe(expected);
  });

  it('labels Import N sheets from ready selection', () => {
    expect(conversationImportLabel(0)).toBe('Import sheets');
    expect(conversationImportLabel(1)).toBe('Import 1 sheet');
    expect(conversationImportLabel(2)).toBe('Import 2 sheets');
  });

  it('readyConversationSheets drops gap / skipped cards', () => {
    expect(
      readyConversationSheets([
        { name: 'Respondents', ready: true },
        { name: 'Broken', ready: false, status: 'Turn 4 missing for R-1' },
        { name: 'Chat', ready: true },
      ]).map(sheet => sheet.name)
    ).toEqual(['Respondents', 'Chat']);
  });

  it('renders L8 sheet cards, Remesh note, preview and Import', () => {
    const onImport = jest.fn();
    const onToggle = jest.fn();
    render(
      <ConversationImportPanel
        preview={{
          filename: 'ai_interviews_wave2.xlsx',
          sheets: [
            {
              name: 'Respondents',
              ready: true,
              status: '✓ ready',
              status_tone: 'ok',
              mapping: 'Respondent ID → ID · [Segment] Age → segment',
            },
            {
              name: 'Track It',
              ready: true,
              status: '✓ ready',
              mapping: 'Respondent ID · Question · Answer · Turn Number',
            },
            {
              name: 'Green Saver',
              ready: false,
              status: 'Turn 4 missing for R-112',
              status_tone: 'warn',
              mapping: 'Turn numbers must start at 1 with no gaps · fix or order top to bottom',
            },
          ],
          preview: {
            respondent_id: 'R-104',
            lines: [
              'Moderator 1 · What do you check first on a bill?',
              'R-104 2 · The total, then whether it’s a real reading.',
            ],
          },
        }}
        selected={new Set(['Respondents', 'Track It'])}
        onToggleSheet={onToggle}
        onImport={onImport}
      />
    );

    expect(screen.getByText(/Conversation data · ai_interviews_wave2.xlsx/i)).toBeInTheDocument();
    expect(
      screen.getByText(/AI-moderated interviews, chatbot or text conversations/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/Sheet · Respondents/i)).toBeInTheDocument();
    expect(screen.getByText(/Sheet · Green Saver/i)).toBeInTheDocument();
    expect(screen.getByText(/Turn 4 missing for R-112/i)).toBeInTheDocument();
    expect(screen.getByText(/Remesh CSV · poll answers become segments/i)).toBeInTheDocument();
    expect(screen.getByText(/re-import adds only new people/i)).toBeInTheDocument();
    expect(screen.getByText(/Preview · R-104/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Import 2 sheets/i }));
    expect(onImport).toHaveBeenCalled();
  });

  it('disables Import when no ready sheets are selected', () => {
    render(
      <ConversationImportPanel
        preview={{
          filename: 'solo.csv',
          sheets: [{ name: 'Sheet1', ready: true, status: '✓ ready', mapping: 'ID · Q · A' }],
        }}
        selected={new Set()}
        onToggleSheet={() => undefined}
        onImport={() => undefined}
      />
    );
    expect(screen.getByRole('button', { name: /Import sheets/i })).toBeDisabled();
  });
});
