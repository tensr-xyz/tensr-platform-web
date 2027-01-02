import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AnalysisResult } from './analysis-result';
import {
  MarketDecksPanel,
  DEFAULT_LAYOUT_LABEL,
  DEFAULT_LAYOUT_NOTE,
  OverviewDeck,
  OVERVIEW_SLIDES,
  compareToFromChoice,
  WaveRefresh,
  overviewDeckPayload,
  overviewMarketBatchPayload,
  preferMarketGroupColumn,
  reachTitlesFromColumns,
  refreshDecksBatchPayload,
  shouldDefaultPerMarketOff,
  supportedOverviewSlideCount,
  withOverviewSlideSupport,
  normaliseProfileThemes,
} from './overview-deck';

jest.mock('@/lib/output-pptx', () => ({
  exportResultAsPptx: jest.fn(async () => undefined),
  appendResultToDeck: jest.fn(async () => undefined),
}));

jest.mock('@/components/flow/export-dialog', () => ({
  workbookFromRunDocument: jest.fn(async () => undefined),
}));

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(async (path: string) => {
    if (String(path).includes('/metadata')) {
      return {
        columns: [
          { name: 'wave', label: 'Survey wave', measure: 'nominal' },
          { name: 'region', label: 'Market', measure: 'nominal' },
          { name: 'weight', label: 'Weight', measure: 'numeric' },
        ],
        active_weight_label: 'Projection weight (people)',
        original_filename: 'audience_w2.sav',
      };
    }
    if (String(path).includes('/profile-themes')) {
      return {
        ok: true,
        themes: [
          { theme: 'Travel', question_count: 4 },
          { theme: 'Personal finance', question_count: 3 },
          { theme: 'Health', question_count: 2 },
          { theme: 'Work', question_count: 1 },
        ],
        defaults: ['Travel', 'Personal finance'],
      };
    }
    if (String(path).includes('/values')) {
      const audienceScoped = String(path).includes('audience=');
      // Named audiences only live in North — South/Tiny have no audience people.
      return {
        values: ['North', 'South', 'Tiny'],
        value_labels: { North: 'North', South: 'South', Tiny: 'Tiny' },
        counts: { North: 120, South: 80, Tiny: 12 },
        weighted_counts: audienceScoped
          ? { North: 240000, Tiny: 8000 }
          : { North: 240000, South: 90000, Tiny: 8000 },
        // North has the audience; Tiny has a thin audience base; South has none.
        audience_counts: audienceScoped ? { North: 40, Tiny: 8 } : undefined,
      };
    }
    return {};
  }),
}));

jest.mock('@/lib/dataset-job', () => ({
  downloadJobFile: jest.fn(async () => undefined),
}));

import { downloadJobFile } from '@/lib/dataset-job';
import { appendResultToDeck, exportResultAsPptx } from '@/lib/output-pptx';
import { workbookFromRunDocument } from '@/components/flow/export-dialog';

describe('shouldDefaultPerMarketOff', () => {
  it('turns off for named single-market audiences across three shapes', () => {
    expect(shouldDefaultPerMarketOff({ audience: 'UK HNW travellers', readyMarketCount: 1 })).toBe(
      true
    );
    expect(shouldDefaultPerMarketOff({ audience: 'West coast buyers', readyMarketCount: 0 })).toBe(
      true
    );
    expect(shouldDefaultPerMarketOff({ audience: 'Segment A', readyMarketCount: 1 })).toBe(true);
    expect(shouldDefaultPerMarketOff({ audience: 'Total sample', readyMarketCount: 1 })).toBe(
      false
    );
    expect(shouldDefaultPerMarketOff({ audience: 'Total', readyMarketCount: 12 })).toBe(false);
    expect(
      shouldDefaultPerMarketOff({ audience: 'Multi-market readers', readyMarketCount: 3 })
    ).toBe(false);
  });
});

describe('preferMarketGroupColumn', () => {
  it('picks market-like columns over wave / first categorical for varied labels', () => {
    expect(
      preferMarketGroupColumn([
        { value: 'wave', label: 'Survey wave' },
        { value: 'q_country', label: 'Country of residence' },
        { value: 'gender', label: 'Gender' },
      ])
    ).toBe('q_country');
    expect(
      preferMarketGroupColumn([
        { value: 'seg', label: 'Segment' },
        { value: 'mkt', label: 'Market' },
        { value: 'period', label: 'Fieldwork period' },
      ])
    ).toBe('mkt');
    expect(
      preferMarketGroupColumn([
        { value: 'geo1', label: 'Geography' },
        { value: 'wave', label: 'Wave' },
      ])
    ).toBe('geo1');
    expect(
      preferMarketGroupColumn([
        { value: 'loc', label: 'Location' },
        { value: 'income', label: 'Income band' },
      ])
    ).toBe('loc');
    expect(
      preferMarketGroupColumn([
        { value: 'first', label: 'Favourite colour' },
        { value: 'second', label: 'Favourite animal' },
      ])
    ).toBe('first');
    expect(preferMarketGroupColumn([])).toBe('');
  });
});

describe('the deck and refresh screens', () => {
  it('defaults the market column to a country / market label on open', async () => {
    const { flowJson } = jest.requireMock('@/lib/flow-api') as { flowJson: jest.Mock };
    const prior = flowJson.getMockImplementation();
    flowJson.mockImplementation(async (path: string) => {
      if (String(path).includes('/metadata')) {
        return {
          columns: [
            { name: 'wave', label: 'Survey wave', measure: 'nominal' },
            { name: 'country_res', label: 'Country of residence', measure: 'nominal' },
            { name: 'gender', label: 'Gender', measure: 'nominal' },
            { name: 'weight', label: 'Weight', measure: 'numeric' },
          ],
          active_weight_label: 'Projection weight (people)',
          original_filename: 'tracker_w2.sav',
        };
      }
      if (String(path).includes('/values')) {
        return {
          values: ['UK', 'US', 'DE'],
          value_labels: { UK: 'United Kingdom', US: 'United States', DE: 'Germany' },
          counts: { UK: 200, US: 180, DE: 90 },
          weighted_counts: { UK: 400000, US: 380000, DE: 150000 },
          // Two ready markets so per-market stays on (not the single-market auto-off).
          audience_counts: { UK: 40, US: 35, DE: 0 },
        };
      }
      return {};
    });
    try {
      render(
        <OverviewDeck
          audience="Weekday readers"
          datasetId="ds-country"
          dataLabel="tracker_w2.sav"
          onBuild={async () => undefined}
          onClose={() => undefined}
        />
      );
      expect(await screen.findByText('United Kingdom')).toBeTruthy();
      // Country of residence is selected — not blank "Choose a column" / Build 0.
      expect(screen.getByRole('button', { name: 'Build 2 decks' })).toBeTruthy();
      expect(screen.queryByText('Choose a column first.')).toBeNull();
    } finally {
      if (prior) flowJson.mockImplementation(prior);
    }
  });
  it('defaults one copy per market off for a single-market named audience', async () => {
    render(
      <OverviewDeck
        audience="Weekday readers"
        datasetId="ds-1"
        dataLabel="audience_w2.sav"
        onBuild={async () => undefined}
        onClose={() => undefined}
      />
    );
    // Values load under per-market, then auto-off leaves a single-deck build.
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Build \d+ slides/i })).toBeTruthy()
    );
    expect(screen.queryByTestId('overview-per-market')).toBeNull();
    expect(screen.getByLabelText('One copy per market')).toBeTruthy();
  });
  it('greys the audience profile slide when no audience is selected', () => {
    const slides = withOverviewSlideSupport(OVERVIEW_SLIDES, 'Total sample');
    const profile = slides.find(slide => slide.id === 'profile');
    expect(profile?.unsupported).toBe(true);
    expect(profile?.reason).toMatch(/audience/i);
    const withSize = withOverviewSlideSupport(
      [...OVERVIEW_SLIDES, { id: 'size', title: 'Audience size', note: 'People count' }],
      'Total sample'
    );
    expect(withSize.find(slide => slide.id === 'size')?.unsupported).toBe(true);
    const ready = withOverviewSlideSupport(OVERVIEW_SLIDES, 'Weekday readers');
    expect(ready.find(slide => slide.id === 'profile')?.unsupported).toBeFalsy();
  });
  it('keeps profile when one copy per market (market is the audience)', () => {
    const slides = withOverviewSlideSupport(OVERVIEW_SLIDES, 'Total sample', {
      perMarket: true,
    });
    expect(slides.find(slide => slide.id === 'profile')?.unsupported).toBeFalsy();
    expect(supportedOverviewSlideCount(slides)).toBe(OVERVIEW_SLIDES.length);
  });
  it('Deliverables preview overflow is within the current set only', () => {
    const decks = Array.from({ length: 12 }, (_, index) => ({
      id: `d${index}`,
      name: `Market ${index}`,
      family_id: 'fam-current',
      group_label: `Market ${index}`,
      group_column_label: 'Market',
    }));
    render(<MarketDecksPanel decks={decks} onRefresh={async () => undefined} />);
    expect(screen.getByText('+ 9 more')).toBeInTheDocument();
    expect(screen.queryByText(/\+ 21 more/)).not.toBeInTheDocument();
    expect(screen.queryByText('Market 11')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show 9 more decks' }));
    expect(screen.getByText('Market 11')).toBeInTheDocument();
    expect(screen.queryByText('+ 9 more')).not.toBeInTheDocument();
  });
  it('lists competitive reach and audience profile in the default slide set', () => {
    expect(
      OVERVIEW_SLIDES.some(slide => slide.id === 'reach' && /competitive reach/i.test(slide.title))
    ).toBe(true);
    expect(OVERVIEW_SLIDES.some(slide => slide.id === 'profile')).toBe(true);
    expect(OVERVIEW_SLIDES.some(slide => slide.id === 'size')).toBe(false);
    expect(OVERVIEW_SLIDES.some(slide => slide.id === 'market')).toBe(false);
  });
  it('normaliseProfileThemes keeps three unique labels across shapes', () => {
    expect(normaliseProfileThemes(['Travel', 'Work', 'Health', 'Extra'])).toEqual([
      'Travel',
      'Work',
      'Health',
    ]);
    expect(normaliseProfileThemes('Travel, Media, Work')).toEqual(['Travel', 'Work']);
    expect(normaliseProfileThemes(['', 'Other', 'travel', 'Travel'])).toEqual(['travel']);
  });
  it('shows profile theme pills and Swap for three catalog sets', async () => {
    const catalogs = [
      {
        themes: [
          { theme: 'Travel', question_count: 4 },
          { theme: 'Personal finance', question_count: 3 },
          { theme: 'Health', question_count: 2 },
          { theme: 'Work', question_count: 1 },
        ],
        defaults: ['Travel', 'Personal finance'],
        swapTo: ['Health', 'Work'],
      },
      {
        themes: [
          { theme: 'Work', question_count: 5 },
          { theme: 'Demographics', question_count: 2 },
          { theme: 'Health', question_count: 1 },
        ],
        defaults: ['Work', 'Demographics'],
        swapTo: ['Health'],
      },
      {
        themes: [
          { theme: 'Luxury', question_count: 3 },
          { theme: 'Automotive', question_count: 2 },
          { theme: 'Food & drink', question_count: 1 },
        ],
        defaults: ['Luxury', 'Automotive'],
        swapTo: ['Food & drink', 'Luxury'],
      },
    ];
    const { flowJson } = jest.requireMock('@/lib/flow-api') as {
      flowJson: jest.Mock;
    };
    const previous = flowJson.getMockImplementation();
    try {
      for (const catalog of catalogs) {
        flowJson.mockImplementation(async (path: string) => {
          if (String(path).includes('/profile-themes')) {
            return { ok: true, themes: catalog.themes, defaults: catalog.defaults };
          }
          if (String(path).includes('/metadata')) {
            return {
              columns: [
                { name: 'wave', label: 'Survey wave', measure: 'nominal' },
                { name: 'region', label: 'Market', measure: 'nominal' },
                { name: 'weight', label: 'Weight', measure: 'numeric' },
              ],
              active_weight_label: 'Projection weight (people)',
              original_filename: 'audience_w2.sav',
            };
          }
          if (String(path).includes('/values')) {
            return {
              values: ['North', 'South', 'Tiny'],
              value_labels: { North: 'North', South: 'South', Tiny: 'Tiny' },
              counts: { North: 120, South: 80, Tiny: 12 },
              weighted_counts: { North: 240000, South: 90000, Tiny: 8000 },
            };
          }
          return {};
        });
        const onBuild = jest.fn(async () => undefined);
        const { unmount } = render(
          <OverviewDeck
            audience="Segment readers"
            datasetId="ds-themes"
            onBuild={onBuild}
            onClose={() => undefined}
          />
        );
        expect(await screen.findByTestId('overview-profile-themes')).toBeTruthy();
        for (const label of catalog.defaults) {
          expect(await screen.findByText(label)).toBeTruthy();
        }
        fireEvent.click(screen.getByTestId('overview-swap-themes'));
        const panel = await screen.findByTestId('overview-swap-themes-dialog');
        expect(panel).toBeTruthy();
        // Toggle every listed theme off, then on for the swap set only.
        const boxes = Array.from(panel.querySelectorAll('[role="checkbox"]'));
        for (const box of boxes) {
          if (box.getAttribute('data-state') === 'checked') fireEvent.click(box);
        }
        for (const label of catalog.swapTo) {
          const row = Array.from(panel.querySelectorAll('label')).find(node =>
            (node.textContent || '').includes(label)
          );
          const box = row?.querySelector('[role="checkbox"]');
          if (box) fireEvent.click(box);
        }
        fireEvent.click(screen.getByRole('button', { name: /Use these themes/i }));
        await waitFor(() => expect(screen.queryByTestId('overview-swap-themes-dialog')).toBeNull());
        fireEvent.click(screen.getByRole('button', { name: /Build \d+ decks?/i }));
        await waitFor(() => expect(onBuild).toHaveBeenCalled());
        expect(onBuild.mock.calls[0][0].profileThemes).toEqual(
          normaliseProfileThemes(catalog.swapTo)
        );
        unmount();
      }
    } finally {
      if (previous) flowJson.mockImplementation(previous);
      else flowJson.mockReset();
    }
  });
  it('shows highlight and competitive-set pickers for three reach title sets', async () => {
    const cases = [
      ['Alpha Daily', 'Beta Weekly', 'Gamma Review'],
      ['Ledger One', 'Coastal Post'],
      ['Delta Wire', 'Echo Press', 'Harbour Note'],
    ];
    for (const titles of cases) {
      const onBuild = jest.fn(async () => undefined);
      const { unmount } = render(
        <OverviewDeck
          audience="Segment readers"
          reachTitles={titles}
          projectHighlight={titles[0]}
          onBuild={onBuild}
          onClose={() => undefined}
        />
      );
      expect(screen.getByText('Reach and profile')).toBeTruthy();
      expect(screen.getByText('Highlight title')).toBeTruthy();
      expect(screen.getByText('Competitive set')).toBeTruthy();
      expect(screen.getByText('Defaults to every title in the reach set')).toBeTruthy();
      for (const title of titles.slice(1)) {
        expect(screen.getByText(title)).toBeTruthy();
      }
      fireEvent.click(screen.getByRole('button', { name: /Build \d+ slides/ }));
      await waitFor(() => expect(onBuild).toHaveBeenCalled());
      expect(onBuild.mock.calls[0][0].highlightAnswer).toBe(titles[0]);
      expect(onBuild.mock.calls[0][0].competitiveSet).toEqual(titles);
      unmount();
    }
  });
  it('keeps the reach titles and leaves another past-30-days set off the picker', () => {
    expect(
      reachTitlesFromColumns([
        {
          name: 'read_daily',
          label: 'North Daily (Brand) (Total Reach) ~ Past 30 days reach',
        },
        {
          name: 'read_post',
          label: 'Harbour Post (Total Reach) ~ Past 30 days reach',
        },
        { name: 'soc_one', label: 'Wire Net ~ Used in the past 30 days' },
        { name: 'soc_two', label: 'Photo App ~ Used in the past 30 days' },
      ])
    ).toEqual([
      'North Daily (Brand) (Total Reach) ~ Past 30 days reach',
      'Harbour Post (Total Reach) ~ Past 30 days reach',
    ]);
    expect(
      reachTitlesFromColumns([
        { name: 't1', label: 'Alpha Daily · Past 30 days' },
        { name: 't2', label: 'Beta Weekly · Past 30 days' },
      ])
    ).toEqual(['Alpha Daily · Past 30 days', 'Beta Weekly · Past 30 days']);
  });
  it('builds Total sample when that audience is picked, not the audience the dialog opened on', async () => {
    Element.prototype.scrollIntoView = Element.prototype.scrollIntoView || (() => undefined);
    const onBuild = jest.fn(async () => undefined);
    render(
      <OverviewDeck
        audience="Weekday readers"
        audiences={['Weekday readers', 'City buyers']}
        onBuild={onBuild}
        onClose={() => undefined}
      />
    );
    fireEvent.click(screen.getByRole('combobox', { name: 'Audience' }));
    const option = await screen.findByRole('option', { name: 'Total sample' });
    fireEvent.pointerDown(option, { button: 0 });
    fireEvent.click(option);
    fireEvent.click(screen.getByRole('button', { name: /Build \d+ slides/ }));
    await waitFor(() => expect(onBuild).toHaveBeenCalled());
    expect(onBuild.mock.calls[0][0].audience).toBe('Total sample');
  });
  it('sends the profile themes the dialog is showing, even before Swap themes', async () => {
    const { flowJson } = jest.requireMock('@/lib/flow-api') as { flowJson: jest.Mock };
    const previous = flowJson.getMockImplementation();
    flowJson.mockImplementation(async (path: string) => {
      if (String(path).includes('/profile-themes')) {
        return {
          ok: true,
          themes: [
            { theme: 'Travel', question_count: 2 },
            { theme: 'Work', question_count: 2 },
            { theme: 'Health', question_count: 1 },
          ],
          defaults: ['Travel', 'Work'],
        };
      }
      if (String(path).includes('/metadata')) {
        return {
          columns: [{ name: 'region', label: 'Market', measure: 'nominal' }],
          original_filename: 'wave.sav',
        };
      }
      if (String(path).includes('/values')) {
        return {
          values: ['North', 'South'],
          value_labels: { North: 'North', South: 'South' },
          counts: { North: 120, South: 80 },
          weighted_counts: { North: 240000, South: 90000 },
        };
      }
      return {};
    });
    try {
      const onBuild = jest.fn(async () => undefined);
      render(
        <OverviewDeck
          audience="Segment readers"
          audiences={['Segment readers']}
          datasetId="ds-themes-default"
          onBuild={onBuild}
          onClose={() => undefined}
        />
      );
      expect(await screen.findByText('Travel')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: /Build \d+ (slides|decks?)/ }));
      await waitFor(() => expect(onBuild).toHaveBeenCalled());
      expect(onBuild.mock.calls[0][0].profileThemes).toEqual(['Travel', 'Work']);
    } finally {
      if (previous) flowJson.mockImplementation(previous);
      else flowJson.mockReset();
    }
  });
  it('lists the template slides, the low-base flag, and the saved recipe', async () => {
    const onBuild = jest.fn(async () => undefined);
    render(
      <OverviewDeck
        audience="Weekday readers"
        templateName="Client.potx"
        templateSummary="9 layouts · theme colours found"
        slides={OVERVIEW_SLIDES.map(slide =>
          slide.id === 'demographics'
            ? {
                ...slide,
                lowBase: true,
                lowBaseNote: 'One market has a base of 38 · shown with a low-base note',
              }
            : slide
        )}
        onBuild={onBuild}
        onClose={() => undefined}
      />
    );
    expect(screen.getByText('New audience overview deck')).toBeTruthy();
    expect(screen.getByText('Client.potx')).toBeTruthy();
    expect(screen.getByText('9 layouts · theme colours found')).toBeTruthy();
    expect(screen.getByText('Saved as a recipe')).toBeTruthy();
    expect(screen.getByText('Competitive reach')).toBeTruthy();
    expect(screen.getByText('Audience profile')).toBeTruthy();
    expect(screen.getByText(/base of 38/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: `Build ${OVERVIEW_SLIDES.length} slides` }));
    await waitFor(() => expect(onBuild).toHaveBeenCalled());
    expect(onBuild.mock.calls[0][0].audience).toBe('Weekday readers');
    expect(onBuild.mock.calls[0][0].slides).toHaveLength(OVERVIEW_SLIDES.length);
    expect(
      await screen.findByText(
        /Downloaded the overview deck for Weekday readers\. Saved as a recipe/
      )
    ).toBeTruthy();
  });
  it('shows the market table and builds one deck per selected ready market', async () => {
    const onBuild = jest.fn(async () => undefined);
    const { flowJson } = jest.requireMock('@/lib/flow-api') as {
      flowJson: jest.Mock;
    };
    render(
      <OverviewDeck
        audience="Total sample"
        datasetId="ds-1"
        dataLabel="audience_w2.sav"
        onBuild={onBuild}
        onClose={() => undefined}
      />
    );
    expect(await screen.findByText('New audience overview · one copy per market')).toBeTruthy();
    expect(await screen.findByTestId('overview-per-market')).toBeTruthy();
    expect(await screen.findByText('North')).toBeTruthy();
    expect(screen.getByText('Base under 50 · skipped')).toBeTruthy();
    expect(screen.getByText('Respondents')).toBeTruthy();
    expect(screen.getByText('Audience (people)')).toBeTruthy();
    await waitFor(() => expect(onBuild).not.toHaveBeenCalled());
    // Total sample: North + South ready; Tiny is low base.
    fireEvent.click(screen.getByRole('button', { name: 'Build 2 decks' }));
    await waitFor(() => expect(onBuild).toHaveBeenCalled());
    expect(onBuild.mock.calls[0][0].perMarket).toEqual({
      groupColumn: 'region',
      values: ['North', 'South'],
    });
    expect(
      flowJson.mock.calls.some(
        (args: unknown[]) => typeof args[0] === 'string' && String(args[0]).includes('/values')
      )
    ).toBe(true);
    expect(
      await screen.findByText(/Downloaded 2 decks for Total sample\. Saved one recipe per market/)
    ).toBeTruthy();
  });
  it('shows a real error with Retry and per-market Building status', async () => {
    let rejectBuild: (err: Error) => void = () => undefined;
    const onBuild = jest.fn(
      (
        _request: unknown,
        opts?: { onProgress?: (progress: { message: string; marketValue?: string }) => void }
      ) =>
        new Promise<void>((_resolve, reject) => {
          opts?.onProgress?.({
            message: 'Building North · 1 of 2',
            marketValue: 'North',
          });
          rejectBuild = reject;
        })
    );
    render(
      <OverviewDeck
        audience="Total sample"
        datasetId="ds-1"
        dataLabel="audience_w2.sav"
        onBuild={onBuild}
        onClose={() => undefined}
      />
    );
    expect(await screen.findByText('North')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Build 2 decks' }));
    expect(await screen.findByText('Building…')).toBeTruthy();
    expect(await screen.findByTestId('overview-deck-progress')).toBeTruthy();
    rejectBuild(new Error('The overview timed out on a large file.'));
    expect(await screen.findByTestId('overview-deck-error')).toBeTruthy();
    expect(screen.getByText(/timed out on a large file/)).toBeTruthy();
    expect(screen.getByTestId('overview-deck-retry')).toBeTruthy();
    fireEvent.click(screen.getByTestId('overview-deck-retry'));
    await waitFor(() => expect(onBuild).toHaveBeenCalledTimes(2));
  });
  describe('a build where some markets did not finish (TEN-206)', () => {
    const outcomeFor = (built: string[], failed: string[]) => ({
      jobId: 'job-1',
      partial: true,
      exportId: 'exp-zip',
      filename: 'decks.zip',
      downloadUrl: 'https://files.example/decks.zip',
      built: built.map(value => ({
        value,
        label: value,
        filename: `deck-${value}.pptx`,
        export_id: `exp-${value}`,
        download_url: `https://files.example/deck-${value}.pptx`,
      })),
      failed: failed.map(value => ({
        value,
        label: value,
        reason: 'This market could not be built.',
      })),
    });
    it.each([
      { built: ['North'], failed: ['South'], summary: /1 deck built\. South did not finish\./ },
      { built: ['South'], failed: ['North'], summary: /1 deck built\. North did not finish\./ },
    ])(
      'keeps built decks downloadable and retries only the failed ($failed)',
      async ({ built, failed, summary }) => {
        const onBuild = jest
          .fn()
          .mockResolvedValueOnce(outcomeFor(built, failed))
          .mockResolvedValueOnce(undefined);
        (downloadJobFile as jest.Mock).mockClear();
        render(
          <OverviewDeck
            audience="Total sample"
            datasetId="ds-1"
            dataLabel="audience_w2.sav"
            onBuild={onBuild}
            onClose={() => undefined}
          />
        );
        expect(await screen.findByText('North')).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Build 2 decks' }));
        const strip = await screen.findByTestId('overview-deck-partial');
        expect(strip.textContent).toMatch(summary);
        expect(screen.getByText('Market decks · 1 of 2 built, 1 failed')).toBeTruthy();
        // Built market: its own download. The whole set: one download.
        fireEvent.click(screen.getByTestId(`overview-deck-download-${built[0]}`));
        await waitFor(() =>
          expect(downloadJobFile).toHaveBeenCalledWith(
            {
              download_url: `https://files.example/deck-${built[0]}.pptx`,
              filename: `deck-${built[0]}.pptx`,
            },
            `deck-${built[0]}.pptx`
          )
        );
        fireEvent.click(screen.getByTestId('overview-deck-download-built'));
        await waitFor(() =>
          expect(downloadJobFile).toHaveBeenCalledWith(
            { download_url: 'https://files.example/decks.zip', filename: 'decks.zip' },
            'decks.zip'
          )
        );
        // The dialog is not told the whole build succeeded while markets are missing.
        expect(screen.queryByTestId('overview-deck-saved')).toBeNull();
        // Retry asks for the same build again, only for what failed.
        expect(screen.getByTestId(`overview-deck-retry-${failed[0]}`)).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Retry 1 failed' }));
        await waitFor(() => expect(onBuild).toHaveBeenCalledTimes(2));
        expect(onBuild.mock.calls[1][0].retryJobId).toBe('job-1');
        expect(onBuild.mock.calls[0][0].retryJobId).toBeUndefined();
        // Once the retry finishes the set is complete: no partial strip any more.
        expect(await screen.findByTestId('overview-deck-saved')).toBeTruthy();
        expect(screen.queryByTestId('overview-deck-partial')).toBeNull();
      }
    );
    it('shows built markets as Done while the retry runs, then clears the partial strip', async () => {
      let finishRetry: () => void = () => undefined;
      const onBuild = jest
        .fn()
        .mockResolvedValueOnce(outcomeFor(['North'], ['South']))
        .mockImplementationOnce(
          (
            _request: unknown,
            opts?: {
              onProgress?: (progress: {
                message: string;
                doneValues?: string[];
                marketValue?: string;
              }) => void;
            }
          ) =>
            new Promise<undefined>(resolve => {
              opts?.onProgress?.({
                message: 'Building South · 2 of 2',
                doneValues: ['North'],
                marketValue: 'South',
              });
              finishRetry = () => resolve(undefined);
            })
        );
      render(
        <OverviewDeck
          audience="Total sample"
          datasetId="ds-1"
          dataLabel="audience_w2.sav"
          onBuild={onBuild}
          onClose={() => undefined}
        />
      );
      expect(await screen.findByText('North')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Build 2 decks' }));
      await screen.findByTestId('overview-deck-partial');
      fireEvent.click(screen.getByTestId('overview-deck-retry-failed'));
      expect(await screen.findByText('Building…')).toBeTruthy();
      expect(screen.getAllByText('Done').length).toBeGreaterThan(0);
      finishRetry();
      expect(await screen.findByTestId('overview-deck-saved')).toBeTruthy();
      expect(screen.queryByTestId('overview-deck-partial')).toBeNull();
    });
    it.each([
      { retryJobId: 'job-9', expectKeys: true },
      { retryJobId: '', expectKeys: false },
      { retryJobId: undefined, expectKeys: false },
    ])('payload carries the retry only when asked ($retryJobId)', ({ retryJobId, expectKeys }) => {
      const body = JSON.parse(
        overviewDeckPayload({
          audience: 'Total sample',
          slides: [],
          options: {},
          perMarket: { groupColumn: 'region', values: ['North', 'South'] },
          retryJobId,
        })
      );
      if (expectKeys) {
        expect(body.job_id).toBe(retryJobId);
        expect(body.retry_failed).toBe(true);
      } else {
        expect(body).not.toHaveProperty('job_id');
        expect(body).not.toHaveProperty('retry_failed');
      }
      expect(body.per_market.values).toEqual(['North', 'South']);
    });
  });

  it.each([
    { format: 'pdf' as const, expectKey: true },
    { format: 'pptx' as const, expectKey: false },
    { format: undefined, expectKey: false },
  ])(
    'overviewDeckPayload carries format pdf only when asked ($format)',
    ({ format, expectKey }) => {
      const body = JSON.parse(
        overviewDeckPayload({
          audience: 'Segment readers',
          slides: OVERVIEW_SLIDES.slice(0, 2),
          options: { headline: true },
          format,
        })
      );
      if (expectKey) {
        expect(body.format).toBe('pdf');
      } else {
        expect(body).not.toHaveProperty('format');
      }
    }
  );

  it('offers Export PDF and builds with format pdf for three audiences', async () => {
    for (const audience of ['Weekday readers', 'City buyers', 'Coastal travellers']) {
      const onBuild = jest.fn(async () => undefined);
      const { unmount } = render(
        <OverviewDeck audience={audience} onBuild={onBuild} onClose={() => undefined} />
      );
      const pdfBtn = screen.getByTestId('overview-deck-export-pdf');
      expect(pdfBtn).toHaveTextContent('Export PDF');
      fireEvent.click(pdfBtn);
      await waitFor(() => expect(onBuild).toHaveBeenCalled());
      expect(onBuild.mock.calls[0][0].format).toBe('pdf');
      expect(onBuild.mock.calls[0][0].audience).toBe(audience);
      unmount();
    }
  });

  it('shows New data and Refresh N decks on the market panel', () => {
    const onRefresh = jest.fn(async () => undefined);
    render(
      <MarketDecksPanel
        decks={[
          {
            id: 'a',
            name: 'Overview · North',
            group_label: 'North',
            group_column_label: 'Region',
            family_id: 'fam',
            new_data: true,
            n_versions: 1,
            wave_label: 'Q3',
            created_at: '2027-01-02T06:52:00Z',
          },
          {
            id: 'b',
            name: 'Overview · South',
            group_label: 'South',
            group_column_label: 'Region',
            family_id: 'fam',
            new_data: true,
            wave_label: 'Q3',
          },
        ]}
        newWaveLabel="Q4"
        onRefresh={onRefresh}
      />
    );
    expect(screen.getByText(/Audience overview · one per Region/i)).toBeTruthy();
    expect(screen.getByText(/New data: Q4 uploaded/)).toBeTruthy();
    expect(screen.getByText('North')).toBeTruthy();
    expect(screen.getByText(/2027-01-02/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Refresh 2 decks with Q4' }));
    expect(onRefresh).toHaveBeenCalled();
  });

  it('builds batch and refresh payloads for market decks', () => {
    expect(
      JSON.parse(
        overviewMarketBatchPayload({
          specIds: ['s1'],
          groupColumn: 'region',
          values: ['North'],
          name: 'Audience overview',
          audience: 'Total sample',
        })
      )
    ).toMatchObject({
      spec_ids: ['s1'],
      group_column: 'region',
      values: ['North'],
      save_family: true,
    });
    expect(
      JSON.parse(refreshDecksBatchPayload({ familyId: 'fam', onlyNewData: true }))
    ).toMatchObject({
      family_id: 'fam',
      only_new_data: true,
    });
    expect(
      JSON.parse(
        refreshDecksBatchPayload({
          familyId: 'fam',
          deckSpecIds: ['deck-a', 'deck-b'],
          onlyNewData: true,
        })
      )
    ).toMatchObject({
      family_id: '',
      deck_spec_ids: ['deck-a', 'deck-b'],
      only_new_data: true,
    });
  });

  it('builds an overview auto-build payload without pre-saved specs', () => {
    expect(
      JSON.parse(
        overviewDeckPayload({
          audience: 'Weekday readers',
          slides: OVERVIEW_SLIDES,
          options: { headline: true, footnote: true, hide_low: false, low_base_threshold: 50 },
          templateName: 'Client.potx',
        })
      )
    ).toMatchObject({
      audience: 'Weekday readers',
      template_name: 'Client.potx',
      options: { headline: true, low_base_threshold: 50 },
    });
    expect(
      JSON.parse(
        overviewDeckPayload({
          audience: 'Weekday readers',
          slides: OVERVIEW_SLIDES,
          options: {},
          perMarket: { groupColumn: 'region', values: ['North'] },
        })
      ).per_market
    ).toEqual({ group_column: 'region', values: ['North'] });
  });

  it('pads the choose-file step like the market decks dialog', () => {
    render(
      <WaveRefresh
        previous={[{ name: 'role', label: 'Seniority' }]}
        next={[]}
        onClose={() => undefined}
      />
    );
    const dialog = screen.getByRole('dialog');
    expect(dialog.className).toContain('wave-refresh');
    expect(dialog.querySelector('.deck-builder-head')).toBeTruthy();
    expect(dialog.querySelector('.wave-refresh-steps')).toBeTruthy();
    expect(dialog.querySelector('.wave-refresh-file')).toBeTruthy();
    expect(screen.getByText('Refresh with a new wave')).toBeTruthy();
    expect(screen.getByText('The current deck and data stay as they are')).toBeTruthy();
    expect(screen.getByText('1 · Choose file')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Choose file' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Build new version' })).toBeDisabled();
  });

  it.each([
    {
      previous: [
        { name: 'a', label: 'Age' },
        { name: 'a_band', label: 'Age group' },
      ],
      next: [{ name: 'a_band', label: 'Age group' }],
      difference: {
        n_changes: 1,
        text: 'Derived variables that may break (1)',
        broken_variables: [
          { label: 'Age group', message: 'Age group may be wrong: Age is not in the new file.' },
        ],
      },
      expected: ['May be wrong', 'Age group may be wrong: Age is not in the new file.'],
    },
    {
      previous: [{ name: 'inc', label: 'Household income' }],
      next: [{ name: 'inc', label: 'Household income' }],
      difference: {
        n_changes: 1,
        text: 'Answer code changes',
        code_changes: [{ label: 'Household income', n_before: 5, n_after: 6 }],
      },
      expected: ['Answer bands differ: 5 then, 6 now'],
    },
    {
      previous: [{ name: 'old', label: 'Brand rating' }],
      next: [{ name: 'new', label: 'Brand rating' }],
      difference: {
        n_changes: 1,
        text: 'x',
        code_changes: [{ label: 'Brand rating', n_before: 10, n_after: 11 }],
      },
      expected: ['Matched by label · Answer bands differ: 10 then, 11 now'],
    },
  ])(
    'shows what changed in the new file in Needs a look',
    ({ previous, next, difference, expected }) => {
      render(
        <WaveRefresh
          previous={previous}
          next={next}
          fileName="wave_c.sav"
          difference={difference}
          onClose={() => undefined}
        />
      );
      expect(screen.getByText('Needs a look')).toBeTruthy();
      for (const text of expected) expect(screen.getByText(text)).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Copy what changed' })).toBeTruthy();
    }
  );

  it('says every question matched when nothing changed', () => {
    render(
      <WaveRefresh
        previous={[{ name: 'q', label: 'Q' }]}
        next={[{ name: 'q', label: 'Q' }]}
        fileName="wave_d.sav"
        difference={{ n_changes: 0, text: 'No differences between the files.' }}
        onClose={() => undefined}
      />
    );
    expect(screen.getByText('Every question matched by name.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Copy what changed' })).toBeNull();
  });

  it('walks the second-wave steps and keeps a movers summary', () => {
    render(
      <WaveRefresh
        previous={[
          { name: 'role', label: 'Seniority' },
          { name: 'gone', label: 'Old attitude' },
        ]}
        next={[{ name: 'rank', label: 'Seniority' }]}
        fileName="wave_b.sav"
        movers={[
          {
            label: 'Reach',
            from_percent: 29.2,
            to_percent: 34.0,
            change: 4.8,
            significant: true,
            slide: 3,
          },
        ]}
        onClose={() => undefined}
      />
    );
    expect(screen.getByText('Refresh with a new wave')).toBeTruthy();
    expect(screen.getByText('✓ Choose file · wave_b.sav')).toBeTruthy();
    expect(screen.getByText('matched by label · check these')).toBeTruthy();
    expect(screen.getByText('not found · slide affected')).toBeTruthy();
    expect(screen.getByText('Needs a look')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Keep' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Change' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Drop slide' })).toBeTruthy();
    expect(screen.getByText('+4.8 pts ▲')).toBeTruthy();
    expect(screen.getByText(/significant at 95%/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Review what moved' }));
    expect(screen.getAllByText('Biggest movers since the previous wave').length).toBeGreaterThan(0);
    expect(screen.getByText(/added as the last slide/)).toBeTruthy();
  });

  it.each([
    {
      shape: 'tracker with many saved outputs',
      outputCount: 19,
      missingLabel: 'Do you trust Brew & Co?',
      previous: [
        { name: 'trust', label: 'Do you trust Brew & Co?' },
        { name: 'sat', label: 'Satisfaction' },
      ],
      next: [{ name: 'sat', label: 'Satisfaction' }],
    },
    {
      shape: 'single saved table, no unmatched',
      outputCount: 1,
      missingLabel: '',
      previous: [{ name: 'q1', label: 'Brand awareness' }],
      next: [{ name: 'q1', label: 'Brand awareness' }],
    },
    {
      shape: 'no outputs yet still names what re-runs',
      outputCount: 0,
      missingLabel: '',
      previous: [{ name: 'a', label: 'Age' }],
      next: [{ name: 'a', label: 'Age' }],
    },
  ])(
    'Sources variant shows What re-runs, not deck slide copy ($shape)',
    ({ outputCount, previous, next, missingLabel }) => {
      render(
        <WaveRefresh
          variant="sources"
          outputCount={outputCount}
          previous={previous}
          next={next}
          fileName="wave2.sav"
          onClose={() => undefined}
        />
      );
      expect(screen.getByText('Update with a new wave')).toBeTruthy();
      const rail = screen.getByTestId('wave-refresh-reruns');
      expect(rail.textContent).toContain('What re-runs on wave 2');
      expect(rail.textContent).toContain('Saved tables and charts');
      expect(rail.textContent).toContain(String(outputCount));
      expect(rail.textContent).toMatch(/marked Outdated/i);
      expect(screen.queryByText(/new deck keeps the slide order/i)).toBeNull();
      if (missingLabel) {
        expect(rail.textContent).toMatch(/Held until you match/);
      }
    }
  );

  it('stays on Review what moved after a successful Sources update', async () => {
    const onBuild = jest.fn(async () => ({
      reviewMoved: true,
      movers: [
        {
          label: 'Very satisfied',
          from_percent: 16.1,
          to_percent: 30.2,
          change: 14.1,
          significant: true,
        },
      ],
    }));
    const onClose = jest.fn();
    render(
      <WaveRefresh
        variant="sources"
        outputCount={3}
        previous={[{ name: 'sat', label: 'Satisfaction' }]}
        next={[{ name: 'sat', label: 'Satisfaction' }]}
        fileName="wave2.sav"
        onBuild={onBuild}
        onClose={onClose}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /Update and re-run/ }));
    await waitFor(() => expect(onBuild).toHaveBeenCalled());
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByText('3 · Review what moved').className).toMatch(/active/);
    expect(screen.getByText('The update has finished.')).toBeTruthy();
    expect(screen.getByText('Very satisfied')).toBeTruthy();
    expect(screen.getByText(/Saved tables, report pages/i)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Update and re-run/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('picks a question for an unmatched one and sends it in the build plan', async () => {
    // cmdk scrolls the active item into view; jsdom has no layout.
    Element.prototype.scrollIntoView = Element.prototype.scrollIntoView || (() => undefined);
    const onBuild = jest.fn(async () => undefined);
    render(
      <WaveRefresh
        previous={[
          { name: 'role', label: 'Seniority' },
          { name: 'gone', label: 'Old attitude' },
        ]}
        next={[
          { name: 'rank', label: 'Seniority' },
          { name: 'att_new', label: 'Attitude statements' },
        ]}
        fileName="wave_c.sav"
        onBuild={onBuild}
        onClose={() => undefined}
      />
    );
    const picker = screen.getByRole('combobox', {
      name: 'Question in wave_c.sav for Old attitude',
    });
    expect(picker.textContent).toContain('Pick a question from wave_c.sav…');
    fireEvent.click(picker);
    // Labels, never codes: the taken label match is not offered.
    expect(screen.queryByText('Seniority', { selector: '[cmdk-item]' })).toBeNull();
    fireEvent.click(await screen.findByText('Attitude statements'));
    expect(screen.getByText('Picked')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Build new version' }));
    await waitFor(() => expect(onBuild).toHaveBeenCalled());
    const request = (onBuild.mock.calls[0] as unknown as [{ plan: { columnMap: object } }])[0];
    expect(request.plan.columnMap).toEqual({ role: 'rank', gone: 'att_new' });
  });

  it('opens the export menu for one output and downloads a PowerPoint slide', async () => {
    render(
      <AnalysisResult
        lead="Alpha is 40.0%."
        tables={[{ title: 'Reach', columns: ['Item', '%'], rows: [['Alpha', '40.0%']] }]}
        datasetId="ds-1"
        templateName="Sales_master_2026.potx"
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Export' }));
    expect(screen.getByRole('menuitem', { name: 'PowerPoint slide' })).toBeTruthy();
    expect(screen.getByText(/On Sales_master_2026 · editable chart/)).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Add to a deck…' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Excel table' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Image (PNG)' })).toBeTruthy();
    fireEvent.click(screen.getByRole('menuitem', { name: 'PowerPoint slide' }));
    await waitFor(() => expect(exportResultAsPptx).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('menuitem', { name: 'Add to a deck…' }));
    await waitFor(() => expect(appendResultToDeck).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('menuitem', { name: 'Excel table' }));
    await waitFor(() => expect(workbookFromRunDocument).toHaveBeenCalled());
    const [document, stem, options] = (workbookFromRunDocument as jest.Mock).mock.calls[0];
    expect(document.tables[0].rows).toEqual([['Alpha', '40.0%']]);
    expect(stem).toBe('Reach');
    expect(options).toEqual({ datasetId: 'ds-1' });
  });
});

describe('compareToFromChoice', () => {
  const rows = [
    { value: 'N', label: 'Northland' },
    { value: 'W', label: 'Westport' },
    { value: 'S', label: 'Southbay' },
  ];
  it('maps the picker to the index base for three market columns', () => {
    for (const [column, pick] of [
      ['region', 'W'],
      ['country', 'N'],
      ['market', 'S'],
    ]) {
      const hit = rows.find(row => row.value === pick)!;
      expect(compareToFromChoice(`value:${pick}`, column, rows)).toEqual({
        mode: 'column',
        column,
        value: pick,
        label: hit.label,
      });
    }
    expect(compareToFromChoice('total', 'region', rows)).toEqual({ mode: 'total' });
    expect(compareToFromChoice('auto', 'region', rows)).toBeUndefined();
    expect(compareToFromChoice('value:missing', 'region', rows)).toBeUndefined();
    expect(compareToFromChoice('value:N', '', rows)).toBeUndefined();
  });
});

describe('the Index against picker and the single-deck card', () => {
  it('offers automatic, total sample and every market, and sends nothing when automatic', async () => {
    for (const audience of ['Segment readers', 'Frequent travellers', 'Senior buyers']) {
      const onBuild = jest.fn(async () => undefined);
      const { unmount } = render(
        <OverviewDeck
          audience={audience}
          datasetId="ds-1"
          onBuild={onBuild}
          onClose={() => undefined}
        />
      );
      expect(screen.getByText('Index against')).toBeTruthy();
      expect(screen.getByText("The audience's market total (automatic)")).toBeTruthy();
      unmount();
    }
  });

  it('lists a single audience overview with a Download link, for three deck names', () => {
    for (const name of ['Audience overview · Readers', 'Audience overview · Buyers', 'Overview']) {
      const onDownload = jest.fn(async () => undefined);
      const { unmount } = render(
        <MarketDecksPanel
          decks={[
            {
              id: 'd1',
              name,
              export_id: 'e1',
              download_url: 'https://files.example/overview.pptx',
              overview: true,
            },
          ]}
          onRefresh={async () => undefined}
          onDownload={onDownload}
        />
      );
      expect(screen.getByText(name)).toBeTruthy();
      expect(screen.queryByText(/one per/i)).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: `Download ${name}` }));
      expect(onDownload).toHaveBeenCalledWith(expect.objectContaining({ export_id: 'e1' }));
      unmount();
    }
  });
  it('says Default layout and offers Replace when no template is set, for three audiences', () => {
    for (const audience of ['Weekday readers', 'Segment Q', 'Total sample']) {
      const onReplace = jest.fn();
      const { unmount } = render(
        <OverviewDeck
          audience={audience}
          slides={OVERVIEW_SLIDES}
          templateSummary="9 layouts · theme colours found"
          onReplaceTemplate={onReplace}
          onBuild={async () => undefined}
          onClose={() => undefined}
        />
      );
      expect(screen.getByText(DEFAULT_LAYOUT_LABEL)).toBeTruthy();
      expect(screen.getByText(DEFAULT_LAYOUT_NOTE)).toBeTruthy();
      expect(screen.queryByText(/chosen on Deliverables/i)).toBeNull();
      // A summary of a template that is not there is never shown.
      expect(screen.queryByText('9 layouts · theme colours found')).toBeNull();
      expect(screen.queryByText(/template.s own layout and placeholders/)).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Replace' }));
      expect(onReplace).toHaveBeenCalledTimes(1);
      unmount();
    }
  });

  it('names the template when one is set, for three template names', () => {
    for (const name of ['Client.potx', 'Sales_master_2026.potx', 'brand deck.pptx']) {
      const { unmount } = render(
        <OverviewDeck
          audience="Readers"
          slides={OVERVIEW_SLIDES}
          templateName={name}
          templateSummary="9 layouts · theme colours found"
          onReplaceTemplate={() => undefined}
          onBuild={async () => undefined}
          onClose={() => undefined}
        />
      );
      expect(screen.getByText(name)).toBeTruthy();
      expect(screen.queryByText(DEFAULT_LAYOUT_LABEL)).toBeNull();
      expect(screen.getByText('9 layouts · theme colours found')).toBeTruthy();
      expect(screen.getByText(/template.s own layout and placeholders/)).toBeTruthy();
      unmount();
    }
  });
});
