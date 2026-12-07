import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { TeamTemplatesScreen } from './team-templates-screen';
import {
  editedTemplateMessage,
  filterTeamTemplates,
  teamTemplateRows,
} from '@/lib/project-templates';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(),
}));

const part = (key: string, label: string, count: number) => ({
  key,
  label,
  count,
  available: count > 0,
});

describe('team templates list helpers (TEN-196)', () => {
  it.each([
    [
      [
        {
          id: 't1',
          name: 'Ad-hoc U&A',
          summary: 'Saved by your team · 3 recipes',
          parts: [part('recipes', 'Recipes', 3)],
          kept: ['recipes'],
        },
        {
          id: 't2',
          title: 'Team template · Tracker house',
          blurb: 'Saved by your team · study brief',
          parts: [part('brief', 'Study brief', 1)],
        },
        { id: '', name: 'Missing id' },
      ],
      ['t1', 't2'],
      ['Ad-hoc U&A', 'Tracker house'],
    ],
    [
      [
        {
          id: 'a',
          name: '  Bare  ',
          parts: [],
          kept: [],
        },
      ],
      ['a'],
      ['Bare'],
    ],
    [[], [], []],
  ])('builds list rows from the templates payload %#', (input, ids, names) => {
    const rows = teamTemplateRows(input as never);
    expect(rows.map(row => row.id)).toEqual(ids);
    expect(rows.map(row => row.name)).toEqual(names);
  });

  it.each([
    ['recipes', ['t1']],
    ['TRACKER', ['t2']],
    ['  ', ['t1', 't2']],
    ['nothing-here', []],
  ])('filters the Templates list by %j', (query, ids) => {
    const rows = teamTemplateRows([
      {
        id: 't1',
        name: 'Ad-hoc U&A',
        summary: 'Saved by your team · 3 recipes',
        parts: [part('recipes', 'Recipes', 3)],
      },
      {
        id: 't2',
        name: 'Tracker house',
        summary: 'Saved by your team · study brief',
        parts: [part('brief', 'Study brief', 1)],
      },
    ]);
    expect(filterTeamTemplates(rows, query).map(row => row.id)).toEqual(ids);
  });

  it('names what an edit kept', () => {
    expect(editedTemplateMessage('House', ['Study brief', 'Recipes'])).toContain(
      'It now keeps study brief and recipes.'
    );
    expect(editedTemplateMessage('House', ['AI settings'])).toContain('It now keeps AI settings.');
  });
});

describe('TeamTemplatesScreen (TEN-196 Projects · Templates)', () => {
  const { flowJson } = jest.requireMock('@/lib/flow-api') as { flowJson: jest.Mock };

  beforeEach(() => {
    flowJson.mockReset();
    flowJson.mockImplementation((path: string, init?: { method?: string; body?: string }) => {
      if (path === '/api/projects/templates' && !init?.method) {
        return Promise.resolve({
          templates: [
            {
              id: 't1',
              name: 'Ad-hoc U&A study',
              summary: 'Saved by your team · 3 recipes · house report style · study brief',
              parts: [
                part('brief', 'Study brief', 1),
                part('recipes', 'Recipes', 3),
                part('deliverables', 'Report layout and decks', 1),
                part('tables', 'Table definitions', 7),
              ],
              kept: ['brief', 'recipes', 'deliverables', 'tables'],
            },
            {
              id: 't2',
              name: 'Brand tracker house',
              summary: 'Saved by your team · study brief · 48 table definitions',
              parts: [part('brief', 'Study brief', 1), part('tables', 'Table definitions', 48)],
              kept: ['brief', 'tables'],
            },
          ],
        });
      }
      if (path === '/api/projects/templates/t1' && init?.method === 'PATCH') {
        const body = JSON.parse(String(init.body || '{}')) as { keep?: string[] };
        return Promise.resolve({
          template: {
            id: 't1',
            name: 'Ad-hoc U&A study',
            summary: 'Saved by your team · study brief · 3 recipes',
            parts: [part('brief', 'Study brief', 1), part('recipes', 'Recipes', 3)],
            kept: body.keep || ['brief', 'recipes'],
          },
        });
      }
      return Promise.resolve({});
    });
  });

  it('lists templates and edits which parts one keeps', async () => {
    render(<TeamTemplatesScreen />);

    expect(await screen.findByText('Ad-hoc U&A study')).toBeInTheDocument();
    expect(screen.getByText('Brand tracker house')).toBeInTheDocument();
    expect(
      screen.getByText(/Team templates save a study's setup without respondent data/i)
    ).toBeInTheDocument();

    const row = screen.getByText('Ad-hoc U&A study').closest('.tt-row');
    expect(row).toBeTruthy();
    fireEvent.click(within(row as HTMLElement).getByRole('button', { name: 'Edit contents' }));

    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByRole('heading', { name: 'Edit template contents' })
    ).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Study brief')).toBeChecked();
    expect(within(dialog).getByLabelText('Table definitions')).toBeChecked();

    fireEvent.click(within(dialog).getByLabelText('Table definitions'));
    fireEvent.click(within(dialog).getByLabelText('Report layout and decks'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save contents' }));

    await waitFor(() => {
      expect(flowJson).toHaveBeenCalledWith(
        '/api/projects/templates/t1',
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ keep: ['brief', 'recipes'] }),
        })
      );
    });
    expect(
      await screen.findByText(/Updated “Ad-hoc U&A study”\. It now keeps study brief and recipes\./)
    ).toBeInTheDocument();
  });

  it('searches the list without using the ticket wording', async () => {
    render(<TeamTemplatesScreen />);
    await screen.findByText('Ad-hoc U&A study');
    fireEvent.change(screen.getByLabelText('Search templates'), {
      target: { value: 'tracker' },
    });
    expect(screen.queryByText('Ad-hoc U&A study')).not.toBeInTheDocument();
    expect(screen.getByText('Brand tracker house')).toBeInTheDocument();
  });
});
