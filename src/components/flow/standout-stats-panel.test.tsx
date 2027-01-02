import { fireEvent, render, screen } from '@testing-library/react';
import {
  StandoutStatsPanel,
  formatStandoutIndexPhrase,
  pickStandoutCompareAudience,
  standoutAddProfileSlidePrompt,
  standoutAudienceForFollowUp,
  standoutCompareActionLabel,
  standoutComparePrompt,
  standoutCompareRequestBody,
  standoutBaseHeading,
  standoutMetaLine,
  standoutProfileSlideRequestBody,
  standoutRankedRows,
  standoutUsesAverageNoun,
  formatStandoutIndexMultiple,
  formatStandoutShare,
} from './standout-stats-panel';
import { resultViewFromToolResults } from './result-tables';
import { resultLead } from './chat-output';

describe('formatStandoutIndexPhrase', () => {
  it('formats Paper 14a multiples with ×', () => {
    expect(formatStandoutIndexPhrase(267)).toBe('2.7× the average');
    expect(formatStandoutIndexPhrase(200)).toBe('2× the average');
  });

  it('TEN-269 C3: names a comparison group; file/rest stay the average', () => {
    expect(formatStandoutIndexPhrase(710, 'French adults')).toBe('7.1× French adults');
    expect(formatStandoutIndexPhrase(200, 'German adults')).toBe('2× German adults');
    expect(formatStandoutIndexPhrase(267, 'people in Chile')).toBe('2.7× people in Chile');
    expect(formatStandoutIndexPhrase(710, 'everyone in the file')).toBe('7.1× the average');
    expect(formatStandoutIndexPhrase(200, 'all respondents')).toBe('2× the average');
    expect(formatStandoutIndexPhrase(267, 'rest of the sample')).toBe('2.7× the average');
    expect(standoutUsesAverageNoun('French adults')).toBe(false);
    expect(standoutUsesAverageNoun('everyone in the file')).toBe(true);
    expect(standoutUsesAverageNoun('everyone else')).toBe(true);
  });
});

describe('StandoutStatsPanel', () => {
  const panel = {
    lead: "Half of US institutional investors read the WSJ, 2.7× the average, and they're nearly 3× as likely to be in the C-suite.",
    audience_label: 'US institutional investors',
    comparison_label: 'Total',
    audience_n: 218,
    weight_phrase: 'Weighted to people.',
    n_above_average: 34,
    min_base: 50,
    low_base_mark: 100,
    themes: [
      {
        theme: 'Media',
        stats: [
          {
            audience_percent: 50,
            percent_label: '50%',
            subject: 'read The Wall Street Journal',
            index: 267,
            index_phrase: '2.7x the average',
          },
          {
            audience_percent: 51,
            percent_label: '51%',
            subject: 'use CNBC',
            index: 260,
            index_phrase: '2.6x the average',
          },
        ],
      },
      {
        theme: 'Work',
        stats: [
          {
            audience_percent: 28,
            percent_label: '28%',
            subject: 'are in the C-suite',
            index: 280,
            index_phrase: '2.8x the average',
          },
        ],
      },
    ],
  };

  it('TEN-269: "Group by theme" shows themed big %, subject, accent index, rules, and actions', () => {
    render(<StandoutStatsPanel panel={panel} />);
    fireEvent.click(screen.getByRole('button', { name: /Group by theme/i }));
    expect(screen.getByTestId('standout-stats-panel')).toBeInTheDocument();
    expect(screen.getByText('Media')).toBeInTheDocument();
    expect(screen.getByText('50%')).toBeInTheDocument();
    expect(screen.getByText('read The Wall Street Journal')).toBeInTheDocument();
    expect(screen.getByText('2.7× the average')).toBeInTheDocument();
    expect(screen.getByText('are in the C-suite')).toBeInTheDocument();
    expect(screen.getByText(/Only answers significantly above the average/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Show all 34 above average/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Show all 34 above average/i }));
    expect(screen.getByRole('button', { name: /Show top standouts/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Show ranked list/i }));
    expect(screen.getByTestId('standout-stats-ranked')).toBeInTheDocument();
  });

  it('TEN-269: action chips call chat follow-up handlers and name a compare audience', () => {
    const onAdd = jest.fn();
    const onCompare = jest.fn();
    render(
      <StandoutStatsPanel
        panel={panel}
        onAddProfileSlide={onAdd}
        onCompare={onCompare}
        compareAudienceLabel="Weekday readers"
      />
    );
    const add = screen.getByRole('button', { name: /Send to profile slide/i });
    const compare = screen.getByRole('button', { name: /Compare with Weekday readers/i });
    expect(add).not.toBeDisabled();
    expect(compare).not.toBeDisabled();
    expect(screen.getByTestId('standout-send-to-profile-slide')).toBe(add);
    fireEvent.click(add);
    fireEvent.click(compare);
    expect(onAdd).toHaveBeenCalledTimes(1);
    expect(onCompare).toHaveBeenCalledTimes(1);
  });

  it('TEN-269 C6: Send to profile slide is visible and clickable on three audience cards', () => {
    const audiences = ['Segment North', 'Weekend shoppers', 'Decision makers'];
    for (const audience of audiences) {
      const onAdd = jest.fn();
      const { unmount } = render(
        <StandoutStatsPanel
          panel={{ ...panel, audience_label: audience }}
          onAddProfileSlide={onAdd}
        />
      );
      const add = screen.getByRole('button', { name: /^Send to profile slide$/i });
      expect(add).not.toBeDisabled();
      fireEvent.click(add);
      expect(onAdd).toHaveBeenCalledTimes(1);
      unmount();
    }
  });
});

describe('standout ranked list (TEN-269)', () => {
  const stat = (
    subject: string,
    audience: number,
    base: number,
    index: number,
    n: number,
    extra: Record<string, unknown> = {}
  ) => ({
    subject,
    audience_percent: audience,
    base_percent: base,
    index,
    audience_n: n,
    ...extra,
  });

  it('lists every kept stat in index order with audience %, comparison % and base', () => {
    const cases = [
      {
        comparison: 'rest of the sample',
        heading: 'Rest of the sample',
        themes: [
          {
            theme: 'Travel',
            stats: [
              stat('fly first class', 20, 4, 500, 292),
              stat('stay in hotels', 30, 12, 250, 292),
            ],
          },
          { theme: 'Media', stats: [stat('read the FT', 47, 14, 330, 292)] },
          { theme: 'Other', stats: [stat('buy jewellery', 27, 5.7, 480, 58, { low_base: true })] },
        ],
        order: ['fly first class', 'buy jewellery', 'read the FT', 'stay in hotels'],
      },
      {
        comparison: 'Total',
        heading: 'All respondents',
        themes: [{ theme: 'Work', stats: [stat('are in the C-suite', 28, 10, 280, 218)] }],
        order: ['are in the C-suite'],
      },
      {
        comparison: 'UK',
        heading: 'UK',
        themes: [
          { theme: 'A', stats: [stat('own a boat', 9.5, 2, 475, 120)] },
          {
            theme: 'B',
            stats: [stat('own a plane', 3, 1, 300, 120), stat('own a car', 60, 20, 300, 120)],
          },
        ],
        order: ['own a boat', 'own a car', 'own a plane'],
      },
    ];
    for (const item of cases) {
      const { unmount } = render(
        <StandoutStatsPanel
          panel={{
            themes: item.themes,
            comparison_label: item.comparison,
            audience_label: 'Audience',
            audience_n: 100,
          }}
        />
      );
      const rows = screen.getAllByTestId('standout-stats-ranked-row');
      expect(rows).toHaveLength(item.order.length);
      item.order.forEach((subject, position) => {
        expect(rows[position]).toHaveTextContent(subject);
      });
      expect(screen.getByRole('columnheader', { name: item.heading })).toBeInTheDocument();
      expect(screen.getByRole('columnheader', { name: /Base \(n\)/ })).toBeInTheDocument();
      unmount();
    }
  });

  it('shows the base and marks a low base on the row', () => {
    render(
      <StandoutStatsPanel
        panel={{
          themes: [
            {
              theme: 'Other',
              stats: [stat('buy jewellery', 27, 5.7, 480, 58, { low_base: true })],
            },
          ],
          comparison_label: 'rest of the sample',
        }}
      />
    );
    const row = screen.getByTestId('standout-stats-ranked-row');
    expect(row).toHaveTextContent('27%');
    expect(row).toHaveTextContent('5.7%');
    expect(row).toHaveTextContent('4.8×');
    expect(row).toHaveTextContent('58');
    expect(row).toHaveTextContent('low base');
  });

  it('formats cells and headings', () => {
    expect(formatStandoutShare(7.5)).toBe('7.5%');
    expect(formatStandoutShare(50.2)).toBe('50%');
    expect(formatStandoutShare(undefined)).toBe('–');
    expect(formatStandoutIndexMultiple(1633)).toBe('16.3×');
    expect(formatStandoutIndexMultiple(200)).toBe('2×');
    expect(formatStandoutIndexMultiple(undefined)).toBe('–');
    expect(standoutBaseHeading('everyone else')).toBe('Everyone else');
    expect(standoutBaseHeading('')).toBe('All respondents');
    expect(standoutRankedRows(undefined)).toEqual([]);
  });
});

describe('standout follow-up prompts (TEN-269 Paper 14a actions)', () => {
  it('TEN-269 C6: profile-slide request body is typed standout fields, not chat text', () => {
    const sample = {
      themes: [
        { theme: 'Media', stats: [{ subject: 'read a daily', index: 200, audience_percent: 50 }] },
      ],
      audience_label: 'Segment Alpha',
    };
    const body = standoutProfileSlideRequestBody(sample, 'fallback audience');
    expect(body.standout.audience_label).toBe('Segment Alpha');
    expect(Array.isArray(body.standout.themes)).toBe(true);
    expect((body.standout.themes as unknown[]).length).toBeGreaterThan(0);
    expect(Array.isArray(body.standout.stats)).toBe(true);
    expect(JSON.stringify(body)).not.toMatch(/Add a profile slide/i);
    const other = standoutProfileSlideRequestBody(
      {
        themes: [{ theme: 'Travel', stats: [{ subject: 'fly often', index: 140 }] }],
        audience_label: 'Frequent travellers',
      },
      'fallback'
    );
    expect(other.standout.audience_label).toBe('Frequent travellers');
    const third = standoutProfileSlideRequestBody(
      { themes: [{ theme: 'Health', stats: [{ subject: 'sleep well', index: 160 }] }] },
      'scoped group'
    );
    expect(third.standout.audience_label).toBe('scoped group');
  });

  it('builds profile-slide prompts for varied audience labels', () => {
    const cases = ['North affluent', 'C-suite decision makers', 'Heavy weekend shoppers'];
    for (const audience of cases) {
      const prompt = standoutAddProfileSlidePrompt(audience);
      expect(prompt).toContain(audience);
      expect(prompt.toLowerCase()).toMatch(/profile slide/);
      expect(prompt.toLowerCase()).toMatch(/deck/);
      expect(prompt).not.toMatch(/\bQ\d+\b/);
    }
    expect(standoutAddProfileSlidePrompt('')).toMatch(/this audience/);
  });

  it('builds compare prompts with and without a named other audience', () => {
    const named = standoutComparePrompt('City professionals', 'Suburban families');
    expect(named).toContain('City professionals');
    expect(named).toContain('Suburban families');
    expect(named.toLowerCase()).toMatch(/standout/);

    const open = standoutComparePrompt('Early adopters');
    expect(open).toContain('Early adopters');
    expect(open.toLowerCase()).toMatch(/another audience/);

    const blank = standoutComparePrompt('');
    expect(blank).toMatch(/this audience/);
    expect(blank.toLowerCase()).toMatch(/another audience/);
  });

  it('labels the compare chip and picks a contrasting saved audience', () => {
    expect(standoutCompareActionLabel('Regional buyers')).toBe('Compare with Regional buyers');
    expect(standoutCompareActionLabel('')).toBe('Compare with another audience');
    expect(standoutCompareActionLabel(undefined)).toBe('Compare with another audience');

    expect(
      pickStandoutCompareAudience('North affluent', [
        'North affluent',
        'South buyers',
        'Weekend travellers',
      ])
    ).toBe('South buyers');
    expect(pickStandoutCompareAudience('Weekend travellers', ['Weekend travellers'])).toBe('');
    expect(pickStandoutCompareAudience('Segment A', ['Segment B', 'Segment C'])).toBe('Segment B');

    const body = standoutCompareRequestBody(
      {
        themes: [],
        audience_label: 'United States, C-suite',
        audience_filter: { column: 'c_suite', op: '=', value: '1' },
        topic: 'Health',
      },
      {
        name: 'UK HNW',
        label: 'UK HNW',
        filter: { combine: 'and', filters: [{ column: 'market', op: '=', value: '1' }] },
      }
    );
    expect(body).toEqual({
      audience_filter: { column: 'c_suite', op: '=', value: '1' },
      audience_label: 'United States, C-suite',
      comparison_filter: { combine: 'and', filters: [{ column: 'market', op: '=', value: '1' }] },
      comparison_label: 'UK HNW',
      topic: 'Health',
    });
    expect(
      standoutCompareRequestBody({ themes: [], audience_label: 'US C-suite' }, { label: 'UK HNW' })
    ).toBeNull();

    expect(
      standoutAudienceForFollowUp({
        themes: [],
        audience_label: '  Mid-market  managers ',
      })
    ).toBe('Mid-market managers');
    expect(standoutAudienceForFollowUp({ themes: [], audience_definition: 'Top spenders' })).toBe(
      'Top spenders'
    );
    expect(standoutAudienceForFollowUp({ themes: [] })).toBe('this audience');
  });
});

describe('standout result wiring', () => {
  it('TEN-269: extracts a standout panel from tool results', () => {
    const view = resultViewFromToolResults({
      analysis_type: 'standout_stats',
      lead: 'Half of the audience read the WSJ, 2.7x the average.',
      audience_label: 'Audience',
      comparison_label: 'Total',
      audience_n: 80,
      weight_phrase: 'Weighted.',
      n_above_average: 6,
      themes: [
        {
          theme: 'Media',
          stats: [
            {
              percent_label: '50%',
              subject: 'read the WSJ',
              index_phrase: '2.7x the average',
              index: 267,
              audience_percent: 50,
            },
          ],
        },
      ],
    });
    expect(view.standout?.themes).toHaveLength(1);
    expect(view.standout?.lead).toMatch(/WSJ/);
    expect(standoutMetaLine(view.standout!)).toContain('Audience vs all respondents');
  });

  it('TEN-269 C6: flat stats without themes still open the standout card', () => {
    const view = resultViewFromToolResults({
      analysis_type: 'standout_stats',
      lead: 'A third sleep well, 1.8x the average.',
      audience_label: 'Segment',
      stats: [
        { theme: 'Health', subject: 'Sleep quality: Yes', index: 180, audience_percent: 33 },
        { theme: 'Health', subject: 'Diet score: Yes', index: 150, audience_percent: 41 },
        { theme: 'Travel', subject: 'Fly often: Yes', index: 140, audience_percent: 22 },
      ],
    });
    expect(view.standout).toBeTruthy();
    expect((view.standout?.themes || []).length).toBeGreaterThanOrEqual(2);
    const subjects = (view.standout?.themes || []).flatMap(g =>
      (g.stats || []).map(s => String(s.subject || ''))
    );
    expect(subjects.some(s => /sleep/i.test(s))).toBe(true);
  });

  it('TEN-269: meta line shows market base, people, and saved-audience disclosure', () => {
    const market = standoutMetaLine({
      themes: [],
      audience_label: 'North affluent',
      comparison_label: 'North',
      audience_n: 223,
      audience_people: 137_400,
      weight_phrase: 'Weighted to people',
    });
    expect(market).toContain('North affluent vs North');
    expect(market).toMatch(/n = 223 \(137\.?4?k\)/);

    const saved = standoutMetaLine({
      themes: [],
      audience_label: 'Heavy users',
      audience_definition: 'Heavy users ($3m+, $100k+ travel)',
      audience_matched: true,
      audience_n: 80,
      comparison_label: 'Total',
    });
    expect(saved).toContain('Using your saved audience Heavy users ($3m+, $100k+ travel)');
    expect(saved).toContain('vs all respondents');

    const unweighted = standoutMetaLine({
      themes: [],
      audience_label: 'Buyers',
      audience_n: 40,
      comparison_label: 'South',
    });
    expect(unweighted).toContain('Buyers vs South');
    expect(unweighted).toContain('n = 40');
    expect(unweighted).not.toContain('Using your saved');
  });

  it('TEN-269: resultLead prefers the standout lead sentence', () => {
    const lead = resultLead('standout_stats; flags: weight_in_use', [
      {
        result: {
          analysis_type: 'standout_stats',
          lead: 'Half of the audience read the WSJ, 2.7x the average.',
          summary: { line: 'Half of the audience read the WSJ, 2.7x the average.' },
        },
      },
    ]);
    expect(lead).toMatch(/Half of the audience read the WSJ/);
  });
});
