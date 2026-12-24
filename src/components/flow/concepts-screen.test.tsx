import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ConceptsScreen, conceptSynonymLine } from './concepts-screen';

const flowJson = jest.fn();

jest.mock('@/lib/flow-api', () => ({
  flowJson: (...args: unknown[]) => flowJson(...args),
}));

describe('ConceptsScreen (J7 / TEN-306 C40)', () => {
  beforeEach(() => {
    flowJson.mockReset();
    flowJson.mockImplementation(async (path: string, init?: { method?: string }) => {
      if (path.endsWith('/concepts') && (!init || init.method === 'GET' || !init.method)) {
        return {
          concepts: [
            {
              id: 'c_b',
              label: 'Concept B — Track It',
              definition: 'App add-on',
              synonyms: ['the app one'],
              letter: 'B',
            },
            {
              id: 'c_a',
              label: 'Concept A — Fixed',
              definition: 'Fixed price',
              synonyms: ['the fixed one'],
              letter: 'A',
            },
          ],
        };
      }
      if (path.endsWith('/concepts/analysis')) {
        return {
          concepts: [],
          cards: [
            {
              id: 'c_b',
              letter: 'B',
              label: 'Concept B — Track It',
              title: 'B · Track It',
              blurb: 'App add-on · also “the app one”',
              badge: '2 mentions · 1 people',
              sentiment_bar: { positive: 50, neutral: 25, negative: 25, unknown: 0 },
              sentiment_label: '1 positive · 0 neutral · 1 negative · 0 unknown',
            },
          ],
          empty_files: [{ id: 'i2', filename: 'empty.txt', label: 'empty' }],
          empty_label: 'No concepts found in 1 file (empty)',
        };
      }
      if (path.includes('/concepts/timeline/')) {
        return {
          timeline: {
            title: 'Concept timeline · French interview',
            hint: 'Click a band',
            legend: 'Dark = discussed',
            letter_order: ['A', 'C'],
            rows: [
              {
                concept_id: 'c_a',
                letter: 'A',
                bands: [{ mention_id: 'm1', start_pct: 10, width_pct: 12, text: 'Quiet focus' }],
              },
              {
                concept_id: 'c_c',
                letter: 'C',
                bands: [
                  { mention_id: 'm2', start_pct: 40, width_pct: 12, text: 'Transparent cup' },
                ],
              },
            ],
          },
        };
      }
      if (path.endsWith('/concepts/run')) {
        return {
          cards: [
            {
              id: 'c_b',
              letter: 'B',
              label: 'Concept B — Track It',
              title: 'B · Track It',
              blurb: 'App add-on · also “the app one”',
              badge: '3 mentions · 2 people',
              sentiment_bar: { positive: 60, neutral: 20, negative: 20, unknown: 0 },
              sentiment_label: '2 positive · 0 neutral · 1 negative · 0 unknown',
            },
          ],
          empty_files: [],
          empty_label: '',
          concepts: [],
        };
      }
      if (path.endsWith('/concepts/dismiss-empty')) {
        return { dismissed: ['empty.txt'] };
      }
      if (path.endsWith('/concepts/export')) {
        return { payload: { format: 'tensr.qual_concepts.v1', concepts: [] } };
      }
      if (
        path.endsWith('/concepts/paste') ||
        (path.endsWith('/concepts') && init?.method === 'PUT')
      ) {
        return {
          concepts: [{ id: 'c1', label: 'Pasted', definition: '', synonyms: ['x'], letter: 'A' }],
        };
      }
      if (path.endsWith('/concepts/suggest')) {
        return {
          concepts: [
            { id: 's1', label: 'Concept A', definition: 'from guide', synonyms: [], letter: 'A' },
          ],
        };
      }
      return {};
    });
  });

  it('shows concept cards, empty banner actions, and timeline bands', async () => {
    render(
      <ConceptsScreen
        projectId="proj_1"
        guideText="## Concept A\nQuiet"
        interviews={[
          { id: 'fr1', filename: 'p11_amelie_fr.docx' },
          { id: 'en1', filename: 'p09_casey.vtt' },
        ]}
      />
    );

    expect(await screen.findByTestId('concepts-screen')).toBeTruthy();
    expect(await screen.findByTestId('concepts-cards')).toBeTruthy();
    expect(screen.getByText(/B · Track It/)).toBeTruthy();
    expect(screen.getByTestId('concepts-empty-banner').textContent).toMatch(/No concepts found/);

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    await waitFor(() =>
      expect(flowJson).toHaveBeenCalledWith(
        '/api/projects/proj_1/concepts/dismiss-empty',
        expect.objectContaining({ method: 'POST' })
      )
    );

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() =>
      expect(flowJson).toHaveBeenCalledWith(
        '/api/projects/proj_1/concepts/run',
        expect.objectContaining({ method: 'POST' })
      )
    );

    expect(screen.getByTestId('concepts-timeline')).toBeTruthy();
  });

  it('edits concept synonyms and saves via the shared Input controls', async () => {
    render(<ConceptsScreen projectId="proj_1" interviews={[{ id: 'i1', filename: 'one.txt' }]} />);
    await screen.findByTestId('concepts-cards');
    fireEvent.click(screen.getByRole('button', { name: 'Edit concepts' }));
    const synonym = await screen.findByLabelText('Concept 1 synonyms');
    fireEvent.change(synonym, { target: { value: 'the app one, meter' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save concepts' }));
    await waitFor(() =>
      expect(flowJson).toHaveBeenCalledWith(
        '/api/projects/proj_1/concepts',
        expect.objectContaining({ method: 'PUT' })
      )
    );
  });

  it('copy/paste opens the paste panel and posts pasted concepts', async () => {
    render(<ConceptsScreen projectId="proj_1" interviews={[]} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Copy · Paste concepts' }));
    expect(await screen.findByTestId('concepts-paste')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Concepts paste'), {
      target: {
        value: JSON.stringify({
          format: 'tensr.qual_concepts.v1',
          concepts: [{ label: 'Pasted', synonyms: ['x'] }],
        }),
      },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Paste into this project' }));
    await waitFor(() =>
      expect(flowJson).toHaveBeenCalledWith(
        '/api/projects/proj_1/concepts/paste',
        expect.objectContaining({ method: 'POST' })
      )
    );
  });

  it('opens the timeline on an interview that has mentions', async () => {
    flowJson.mockImplementation(async (path: string) => {
      if (path.endsWith('/concepts')) {
        return { concepts: [{ id: 'c_a', label: 'Concept A', synonyms: ['quiet'], letter: 'A' }] };
      }
      if (path.endsWith('/concepts/analysis')) {
        return {
          concepts: [{ id: 'c_a', label: 'Concept A', letter: 'A' }],
          cards: [{ id: 'c_a', letter: 'A', label: 'Concept A', badge: '2 mentions · 1 people' }],
          mentions: [{ id: 'm1', concept_id: 'c_a', interview_id: 'talked', text: 'quiet' }],
          empty_files: [],
          empty_label: '',
        };
      }
      if (path.includes('/concepts/timeline/talked')) {
        return {
          timeline: {
            title: 'Concept timeline · talked',
            letter_order: ['A'],
            rows: [
              {
                concept_id: 'c_a',
                letter: 'A',
                bands: [{ mention_id: 'm1', start_pct: 10, width_pct: 12, text: 'quiet' }],
              },
            ],
          },
        };
      }
      if (path.includes('/concepts/timeline/')) {
        return { timeline: { title: 'Concept timeline · empty', letter_order: [], rows: [] } };
      }
      return {};
    });

    render(
      <ConceptsScreen
        projectId="proj_1"
        interviews={[
          { id: 'silent', filename: 'silent.txt' },
          { id: 'talked', filename: 'talked.txt' },
        ]}
      />
    );

    expect(await screen.findByText(/Concept timeline · talked/)).toBeTruthy();
    expect(flowJson).toHaveBeenCalledWith('/api/projects/proj_1/concepts/timeline/talked');
  });

  it('builds synonym blurbs without codes', () => {
    expect(
      conceptSynonymLine({
        id: 'c',
        label: 'Concept B — Track It',
        definition: 'App add-on',
        synonyms: ['the app one'],
      })
    ).toMatch(/the app one/);
  });
});
