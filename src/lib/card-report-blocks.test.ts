import {
  CARD_REPORT_REGISTRY,
  cardReportBlocksFromTables,
  cardReportRegistryOps,
  cardWantsChartAndTable,
  preferredCardTableTitle,
  type CardReportTable,
} from '@/lib/card-report-blocks';
import {
  enrichPinFromRunDocument,
  pinStory,
  type RunDocument,
} from '@/components/flow/run-document';
import { pageFromPin } from '@/lib/report-document';
import { labelledPageTableFromRunTables } from '@/components/flow/report-editor';

/**
 * TEN-96 C7: Add to Report must use each card's declared chart + table, never
 * the generic "first table → % bars" path. Cases use varied synthetic shapes
 * (not QA prompts or fixture numbers).
 */

function doc(op: string, tables: CardReportTable[], summary = 'A finding.'): RunDocument {
  return {
    title: op,
    op,
    summary,
    base: 100,
    createdAt: '2026-12-09T12:00:00Z',
    tables: tables.map(table => ({
      title: table.title,
      columns: table.columns,
      rows: table.rows,
    })),
    checks: [],
    script: '',
  };
}

const CASES: Array<{
  name: string;
  op: string;
  tables: CardReportTable[];
  expectTable: string;
  expectBarLabels?: string[];
  expectCurveSeries?: string[];
  expectChartKind: 'bars' | 'curves' | 'none';
}> = [
  {
    name: 'TURF media titles — incremental reach, not summary dump',
    op: 'turf',
    tables: [
      {
        title: 'Reach and frequency',
        columns: ['Metric', 'Value'],
        rows: [
          ['Reach', '46.0%'],
          ['Mean frequency', '1.3'],
          ['Portfolio size', '2'],
          ['Item noun', 'title'],
          ['Frequency sentence', 'On average, people who read either title read 1.3 of the two.'],
        ],
      },
      {
        title: 'Selected items',
        columns: ['Item'],
        rows: [['The Daily Post'], ['Nightly Wire']],
      },
      {
        title: 'Incremental reach',
        columns: ['Item added', 'Reach', 'Incremental'],
        rows: [
          ['The Daily Post', '38.0%', '38.0%'],
          ['Nightly Wire', '46.0%', '8.0%'],
        ],
      },
    ],
    expectTable: 'Incremental reach',
    expectBarLabels: ['The Daily Post', 'Nightly Wire'],
    expectChartKind: 'bars',
  },
  {
    name: 'TURF grocery brands — three-item reach ladder',
    op: 'turf',
    tables: [
      {
        title: 'Reach and frequency',
        columns: ['Metric', 'Value'],
        rows: [
          ['Reach', '71.2%'],
          ['Mean frequency', '1.8'],
          ['Portfolio size', '3'],
          ['Item noun', 'brand'],
        ],
      },
      {
        title: 'Incremental reach',
        columns: ['Item added', 'Reach', 'Incremental'],
        rows: [
          ['Oak & Bean', '41.0%', '41.0%'],
          ['Harbour Roast', '58.5%', '17.5%'],
          ['Field Blend', '71.2%', '12.7%'],
        ],
      },
    ],
    expectTable: 'Incremental reach',
    expectBarLabels: ['Oak & Bean', 'Harbour Roast', 'Field Blend'],
    expectChartKind: 'bars',
  },
  {
    name: 'MaxDiff eight features — all share bars, Preference share table',
    op: 'maxdiff_count',
    tables: [
      {
        title: 'Utilities',
        columns: ['Item', 'Utility'],
        rows: [
          ['Price', '1.2'],
          ['Taste', '0.9'],
        ],
      },
      {
        title: 'Columns',
        columns: ['Code', 'Label'],
        rows: [
          ['1', 'Mainstream'],
          ['2', 'Premium'],
        ],
      },
      {
        title: 'Preference share',
        columns: ['Item', 'Share'],
        rows: [
          ['Price', '18.6%'],
          ['Taste', '16.0%'],
          ['Health', '13.2%'],
          ['Brand trust', '12.3%'],
          ['Convenience', '11.7%'],
          ['Sustainability', '10.8%'],
          ['Packaging', '9.4%'],
          ['Availability', '8.0%'],
        ],
      },
    ],
    expectTable: 'Preference share',
    expectBarLabels: [
      'Price',
      'Taste',
      'Health',
      'Brand trust',
      'Convenience',
      'Sustainability',
      'Packaging',
      'Availability',
    ],
    expectChartKind: 'bars',
  },
  {
    name: 'MaxDiff MNL — still Preference share, never utilities-as-bars',
    op: 'maxdiff_mnl',
    tables: [
      {
        title: 'Utilities',
        columns: ['Item', 'Utility'],
        rows: [
          ['Maps', '2.1'],
          ['Music', '1.4'],
          ['Podcasts', '0.8'],
        ],
      },
      {
        title: 'Preference share',
        columns: ['Item', 'Share'],
        rows: [
          ['Maps', '41.0%'],
          ['Music', '33.0%'],
          ['Podcasts', '26.0%'],
        ],
      },
    ],
    expectTable: 'Preference share',
    expectBarLabels: ['Maps', 'Music', 'Podcasts'],
    expectChartKind: 'bars',
  },
  {
    name: 'Conjoint attribute importance — not first utilities matrix',
    op: 'conjoint_mnl',
    tables: [
      {
        title: 'Utilities',
        columns: ['Level', 'Utility'],
        rows: [
          ['Red', '0.4'],
          ['Blue', '0.2'],
        ],
      },
      {
        title: 'Attribute importance',
        columns: ['Attribute', 'Importance'],
        rows: [
          ['Colour', '42.0%'],
          ['Size', '33.0%'],
          ['Finish', '25.0%'],
        ],
      },
    ],
    expectTable: 'Attribute importance',
    expectBarLabels: ['Colour', 'Size', 'Finish'],
    expectChartKind: 'bars',
  },
  {
    name: 'Drivers — importance by label, not model-fit key/value',
    op: 'drivers',
    tables: [
      {
        title: 'Model fit',
        columns: ['Metric', 'Value'],
        rows: [
          ['R²', '0.42'],
          ['n', '240'],
        ],
      },
      {
        title: 'Driver importance',
        columns: ['Driver', '% of explained variance', 'Direction'],
        rows: [
          ['Aroma', '38.0%', 'positive'],
          ['Service speed', '27.5%', 'positive'],
          ['Price fairness', '22.0%', 'positive'],
          ['Seating', '12.5%', 'negative'],
        ],
      },
    ],
    expectTable: 'Driver importance',
    expectBarLabels: ['Aroma', 'Service speed', 'Price fairness', 'Seating'],
    expectChartKind: 'bars',
  },
  {
    name: 'Van Westendorp — curves, never Price points as % bars',
    op: 'van_westendorp',
    tables: [
      {
        title: 'Price points',
        columns: ['Price point', 'Price'],
        rows: [
          ['Intersection', '2.50'],
          ['Optimal', '2.50'],
          ['Marginal cheapness', '2.25'],
          ['Marginal expensiveness', '2.75'],
        ],
      },
      {
        title: 'Price curves',
        columns: ['Price', 'Too cheap', 'Cheap', 'Expensive', 'Too expensive'],
        rows: [
          ['1.00', '0.90', '0.80', '0.05', '0.02'],
          ['2.00', '0.55', '0.45', '0.20', '0.10'],
          ['3.00', '0.20', '0.15', '0.55', '0.40'],
          ['4.00', '0.05', '0.04', '0.85', '0.70'],
        ],
      },
    ],
    expectTable: 'Price curves',
    expectCurveSeries: ['Too cheap', 'Cheap', 'Expensive', 'Too expensive'],
    expectChartKind: 'curves',
  },
  {
    name: 'Gabor-Granger — purchase/revenue curves, not a key/value dump',
    op: 'gabor_granger',
    tables: [
      {
        title: 'Revenue-maximising price',
        columns: ['Metric', 'Value'],
        rows: [
          ['Revenue-maximising price', '1.49'],
          ['Willing to buy', '58.1%'],
        ],
      },
      {
        title: 'Purchase curve',
        columns: ['Price', 'Willing to buy', 'Revenue'],
        rows: [
          ['0.99', '72.0%', '0.71'],
          ['1.49', '58.1%', '0.87'],
          ['1.99', '41.0%', '0.82'],
          ['2.49', '28.0%', '0.70'],
        ],
      },
    ],
    expectTable: 'Purchase curve',
    expectCurveSeries: ['Willing to buy', 'Revenue'],
    expectChartKind: 'curves',
  },
  {
    name: 'Weighted drivers — same table/chart contract',
    op: 'driver_analysis',
    tables: [
      {
        title: 'Driver importance',
        columns: ['Driver', '% of explained variance', 'Direction'],
        rows: [
          ['Trust', '55.0%'],
          ['Value', '30.0%'],
          ['Novelty', '15.0%'],
        ],
      },
      {
        title: 'Model fit',
        columns: ['Metric', 'Value'],
        rows: [
          ['R²', '0.61'],
          ['n', '400'],
        ],
      },
    ],
    expectTable: 'Driver importance',
    expectBarLabels: ['Trust', 'Value', 'Novelty'],
    expectChartKind: 'bars',
  },
];

describe('TEN-96 C7 card report blocks registry', () => {
  it('covers every card family named in the criterion', () => {
    const ops = cardReportRegistryOps().join(' ');
    for (const needed of [
      'turf',
      'maxdiff',
      'conjoint',
      'van_westendorp',
      'gabor_granger',
      'drivers',
    ]) {
      expect(ops).toContain(needed);
    }
    expect(CARD_REPORT_REGISTRY.length).toBeGreaterThanOrEqual(6);
  });

  it.each(CASES)(
    '$name → blocks match the card',
    ({ op, tables, expectTable, expectBarLabels, expectCurveSeries, expectChartKind }) => {
      const blocks = cardReportBlocksFromTables(op, tables);
      expect(blocks).not.toBeNull();
      expect(blocks!.tableTitle).toBe(expectTable);
      expect(blocks!.chartKind).toBe(expectChartKind);
      if (expectBarLabels) {
        expect(blocks!.bars.map(bar => bar.label)).toEqual(expectBarLabels);
        // Never invent % bars from a key/value summary (Reach / Optimal / R²).
        expect(blocks!.bars.map(bar => bar.label)).not.toEqual(
          expect.arrayContaining(['Reach', 'Optimal', 'R²', 'Intersection'])
        );
      }
      if (expectCurveSeries) {
        expect(blocks!.curveChart?.series.map(series => series.label)).toEqual(expectCurveSeries);
        expect(blocks!.bars).toEqual([]);
      }
      expect(preferredCardTableTitle(op)).toBe(expectTable);
      expect(cardWantsChartAndTable(op)).toBe(true);
    }
  );

  it.each(CASES)(
    '$name → pinStory / Add to Report uses those blocks (not first table)',
    ({ op, tables, expectTable, expectBarLabels, expectCurveSeries, expectChartKind }) => {
      const document = doc(op, tables, `${op} finding.`);
      const story = pinStory(document);
      if (expectBarLabels) {
        expect(story.bars.map(bar => bar.label)).toEqual(expectBarLabels);
      } else {
        expect(story.bars).toEqual([]);
      }
      const enriched = enrichPinFromRunDocument(
        {
          id: `pin-${op}`,
          runId: `run-${op}`,
          headline: '',
          support: '',
          citation: op,
          afterId: 'end',
          deck: true,
          topline: true,
          keepLive: true,
          op,
        },
        document
      );
      if (expectBarLabels) {
        expect(enriched.bars?.map(bar => bar.label)).toEqual(expectBarLabels);
      }
      if (expectChartKind === 'curves') {
        expect(enriched.curveChart?.series.map(series => series.label)).toEqual(expectCurveSeries);
        expect(enriched.bars || []).toEqual([]);
      }
      const page = pageFromPin({
        id: enriched.id,
        runId: enriched.runId,
        headline: enriched.headline || 'Finding',
        support: enriched.support,
        bars: enriched.bars,
        curveChart: enriched.curveChart,
        op: enriched.op,
        deck: true,
        keepLive: true,
      });
      expect(page).not.toBeNull();
      const kinds = page!.objects.map(obj => obj.kind);
      expect(kinds).toContain('chart');
      expect(kinds).toContain('table');
      const labelled = labelledPageTableFromRunTables(tables, { op });
      expect(labelled?.title).toBe(expectTable);
      // Columns key-map must not rewrite Preference share / Incremental labels.
      if (expectBarLabels?.[0]) {
        const body = (labelled?.rows || []).slice(1).map(row => row[0]);
        expect(body).toEqual(expect.arrayContaining([expectBarLabels[0]]));
        expect(body).not.toContain('Mainstream');
        expect(body).not.toContain('Premium');
      }
    }
  );
});
