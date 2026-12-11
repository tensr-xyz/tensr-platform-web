/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  ConceptScorecardScreen,
  codeLines,
  formatPercent,
  preferenceCell,
  scorecardRequestBody,
  type ScorecardRow,
} from './concept-scorecard-screen';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(),
}));

import { flowJson } from '@/lib/flow-api';

const flowJsonMock = flowJson as jest.MockedFunction<typeof flowJson>;

const CONCEPTS = [
  { id: 'concept_a', label: 'Concept A — Quiet focus', description: 'Quiet seat', letter: 'A' },
  { id: 'concept_b', label: 'Concept B — Speed lane', description: 'Fast lane', letter: 'B' },
  { id: 'concept_c', label: 'Concept C — Transparent cup', description: 'Fair cup', letter: 'C' },
];

const INTERVIEWS = [
  {
    id: 'p1',
    preferred_concept_id: 'concept_b',
    reached_concept_section: true,
    segments: { Age: '18-34' },
    liked_for: { concept_b: [{ label: 'Seeing every charge' }] },
    put_off_by: { concept_b: [{ label: 'Paying for an app' }] },
  },
  {
    id: 'p2',
    preferred_concept_id: 'concept_a',
    reached_concept_section: true,
    segments: { Age: '35+' },
  },
  {
    id: 'p3',
    preferred_concept_id: 'concept_a',
    reached_concept_section: true,
    segments: { Age: '18-34' },
  },
  {
    id: 'p4',
    preferred_concept_id: null,
    reached_concept_section: false,
    segments: { Age: '35+' },
  },
];

function scorecardPayload(overrides: Record<string, unknown> = {}) {
  return {
    scorecard: {
      badge: 'Concept test',
      meta: '3 concepts · survey n = 200 weighted · 3 of 4 interviews reached section 3',
      lead: 'Speed lane wins on preference (41%) and the interviews say why: people want seeing every charge.',
      footnote:
        'Liking and preference are survey figures, weighted, with sig letters against the other concepts at 95%.',
      reached_count: 3,
      interview_total: 4,
      segment_options: ['18-34', '35+'],
      segment_filter: null,
      rows: [
        {
          id: 'concept_b',
          label: 'B · Speed lane',
          short_label: 'Speed lane',
          description: 'Fast lane',
          liking_top2_percent: 58,
          preference_percent: 41,
          preferred_letters: 'AC',
          preference_display: '41% AC',
          interview_prefer_count: 1,
          interview_prefer_label: '1 of 3',
          liked_for: [{ display: 'Seeing every charge · 1 of 3 · 28%' }],
          put_off_by: [{ display: 'Paying for an app · 1 of 3 · 9%' }],
          winner: true,
        },
        {
          id: 'concept_a',
          label: 'A · Quiet focus',
          short_label: 'Quiet focus',
          description: 'Quiet seat',
          liking_top2_percent: 52,
          preference_percent: 34,
          preferred_letters: 'C',
          preference_display: '34% C',
          interview_prefer_count: 2,
          interview_prefer_label: '2 of 3',
          liked_for: [{ display: 'Knowing the price · 2 of 3 · 22%' }],
          put_off_by: [{ display: 'Locked in · 1 of 3 · 15%' }],
          winner: false,
        },
        {
          id: 'concept_c',
          label: 'C · Transparent cup',
          short_label: 'Transparent cup',
          description: 'Fair cup',
          liking_top2_percent: 55,
          preference_percent: 25,
          preferred_letters: '',
          preference_display: '25%',
          interview_prefer_count: 0,
          interview_prefer_label: '0 of 3',
          liked_for: [],
          put_off_by: [{ display: "Won't pay more · 0 of 3 · 24%" }],
          winner: false,
        },
      ],
      ...overrides,
    },
  };
}

describe('concept scorecard helpers', () => {
  it.each([
    [58, '58%'],
    [0, '0%'],
    [null, '—'],
    [undefined, '—'],
  ])('formatPercent(%s) → %s', (value, expected) => {
    expect(formatPercent(value as number | null | undefined)).toBe(expected);
  });

  it.each([
    [
      { preference_display: '41% AC', preferred_letters: 'AC', preference_percent: 41 },
      { text: '41%', letters: 'AC', sig: true },
    ],
    [
      { preference_percent: 25, preferred_letters: '' },
      { text: '25%', letters: '', sig: false },
    ],
    [
      { preference_display: '34% C', preferred_letters: 'C' },
      { text: '34%', letters: 'C', sig: true },
    ],
  ])('preferenceCell %#', (row, expected) => {
    expect(preferenceCell(row as ScorecardRow)).toEqual(expected);
  });

  it('codeLines keeps display text', () => {
    expect(
      codeLines([
        { display: 'Seeing every charge · 4 of 10 · 28%' },
        { label: 'Catching mistakes' },
        { display: '' },
      ])
    ).toEqual(['Seeing every charge · 4 of 10 · 28%', 'Catching mistakes']);
  });

  it('scorecardRequestBody never invents fixture column names', () => {
    const body = scorecardRequestBody({
      concepts: CONCEPTS,
      interviews: INTERVIEWS,
      segmentFilter: '18-34',
      addSlide: true,
    });
    expect(body.segment_filter).toBe('18-34');
    expect(body.add_slide).toBe(true);
    expect(JSON.stringify(body)).not.toContain('sat_brewco');
    expect(JSON.stringify(body)).not.toContain('resp_id');
  });
});

describe('ConceptScorecardScreen (Q5)', () => {
  beforeEach(() => {
    flowJsonMock.mockReset();
    flowJsonMock.mockResolvedValue(scorecardPayload());
  });

  it('renders the Q5 table with liking, preference letters, interviews and codes', async () => {
    render(
      <ConceptScorecardScreen projectId="proj_1" concepts={CONCEPTS} interviews={INTERVIEWS} />
    );
    await waitFor(() => expect(screen.getByTestId('concept-scorecard')).toBeTruthy());
    expect(screen.getByText('Concept test')).toBeTruthy();
    expect(screen.getByText(/Speed lane wins on preference/)).toBeTruthy();
    expect(screen.getByText('B · Speed lane')).toBeTruthy();
    expect(screen.getByText('58%')).toBeTruthy();
    expect(screen.getByText('41%')).toBeTruthy();
    expect(screen.getByText('AC')).toBeTruthy();
    expect(screen.getByText('1 of 3')).toBeTruthy();
    expect(screen.getByText(/Seeing every charge/)).toBeTruthy();
    expect(screen.getByTestId('concept-scorecard-row-concept_b').getAttribute('data-winner')).toBe(
      'true'
    );
  });

  it('split by age band posts the segment filter (pointer click)', async () => {
    render(
      <ConceptScorecardScreen projectId="proj_1" concepts={CONCEPTS} interviews={INTERVIEWS} />
    );
    await waitFor(() => expect(screen.getByTestId('concept-scorecard')).toBeTruthy());
    flowJsonMock.mockClear();
    flowJsonMock.mockResolvedValue(scorecardPayload({ segment_filter: '18-34', reached_count: 2 }));
    const split = screen.getByTestId('concept-scorecard-split-18-34');
    fireEvent.pointerDown(split);
    fireEvent.click(split);
    await waitFor(() => expect(flowJsonMock).toHaveBeenCalled());
    const body = JSON.parse(String(flowJsonMock.mock.calls[0]?.[1]?.body || '{}'));
    expect(body.segment_filter).toBe('18-34');
  });

  it('add scorecard slide to deck requests add_slide and surfaces the note', async () => {
    const onSlideAdded = jest.fn();
    flowJsonMock.mockResolvedValue({
      ...scorecardPayload(),
      slide: { kind: 'concept_scorecard', title: 'Concept scorecard', lead: 'Lead' },
    });
    render(
      <ConceptScorecardScreen
        projectId="proj_1"
        concepts={CONCEPTS}
        interviews={INTERVIEWS}
        onSlideAdded={onSlideAdded}
      />
    );
    await waitFor(() => expect(screen.getByTestId('concept-scorecard')).toBeTruthy());
    flowJsonMock.mockClear();
    flowJsonMock.mockResolvedValue({
      ...scorecardPayload(),
      slide: { kind: 'concept_scorecard', title: 'Concept scorecard', lead: 'Lead' },
    });
    fireEvent.click(screen.getByTestId('concept-scorecard-add-slide'));
    await waitFor(() => expect(onSlideAdded).toHaveBeenCalled());
    expect(onSlideAdded.mock.calls[0]?.[0]).toEqual(
      expect.objectContaining({ kind: 'concept_scorecard' })
    );
    expect(screen.getByText(/Scorecard slide ready/)).toBeTruthy();
    const body = JSON.parse(String(flowJsonMock.mock.calls[0]?.[1]?.body || '{}'));
    expect(body.add_slide).toBe(true);
  });

  it('shows empty state when there are no concepts', () => {
    render(<ConceptScorecardScreen projectId="proj_1" concepts={[]} interviews={[]} />);
    expect(screen.getByTestId('concept-scorecard-empty').textContent).toMatch(/Add concepts/);
  });
});
