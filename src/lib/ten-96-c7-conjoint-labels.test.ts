/**
 * TEN-96 C7: Add to Report must use the same attribute labels as the conjoint card.
 * The section table can still name the bars with column codes while Level utilities
 * already carry the card labels.
 */

import {
  enrichPinFromRunDocument,
  pinStory,
  runDocument,
} from '@/components/flow/run-document';
import { cardReportBlocksFromTables } from '@/lib/card-report-blocks';
import { pageFromPin } from '@/lib/report-document';
import { labelledPageTableFromRunTables } from '@/components/flow/report-editor';

const CASES = [
  {
    name: 'choice fixture codes beside labelled levels',
    importance: [
      ['brand', '20.034'],
      ['price', '43.464'],
      ['pack', '36.502'],
    ],
    levels: [
      ['Brand', 'Field Fresh', '0.000'],
      ['Brand', 'Oat Co', '0.259'],
      ['Price', '£1.99', '0.000'],
      ['Price', '£3.49', '-0.724'],
      ['Pack', '1 litre', '0.000'],
      ['Pack', '500 ml', '-1.792'],
    ],
    labels: ['Brand', 'Price', 'Pack'],
  },
  {
    name: 'subscription codes beside labelled levels',
    importance: [
      ['maker', '22.5'],
      ['plan', '31.0'],
      ['price', '46.5'],
    ],
    levels: [
      ['Maker', 'Atlas', '0.000'],
      ['Maker', 'Beacon', '0.310'],
      ['Plan', 'Basic', '0.000'],
      ['Plan', 'Plus', '0.180'],
      ['Price', '9', '0.000'],
      ['Price', '15', '-0.640'],
    ],
    labels: ['Maker', 'Plan', 'Price'],
  },
];

function storedRun(importance: string[][], levels: string[][]) {
  return runDocument({
    op: 'conjoint_mnl',
    title: 'Conjoint',
    report: {
      summary: 'Price has the largest attribute importance.',
      tables: [
        {
          title: 'Attribute importance',
          columns: ['Attribute', 'Importance'],
          rows: importance,
        },
        {
          title: 'Level utilities',
          columns: ['Attribute', 'Level', 'Utility'],
          rows: levels,
        },
      ],
    },
  });
}

describe('TEN-96 C7 conjoint report labels', () => {
  it.each(CASES)('$name', ({ importance, levels, labels }) => {
    const document = storedRun(importance, levels);
    const table = document.tables.find(item => item.title === 'Attribute importance');
    expect(table?.rows.map(row => row[0])).toEqual(labels);

    const blocks = cardReportBlocksFromTables(document.op, document.tables);
    expect(blocks?.bars.map(bar => bar.label)).toEqual(labels);

    const story = pinStory(document);
    expect(story.bars.map(bar => bar.label)).toEqual(labels);
    expect(story.bars.map(bar => bar.label)).not.toEqual(
      importance.map(row => row[0])
    );

    const enriched = enrichPinFromRunDocument(
      {
        id: 'pin-conjoint',
        runId: 'run-conjoint',
        headline: '',
        support: '',
        citation: 'conjoint_mnl',
        afterId: 'end',
        deck: true,
        topline: true,
        keepLive: true,
        op: 'conjoint_mnl',
      },
      document
    );
    expect(enriched.bars?.map(bar => bar.label)).toEqual(labels);

    const page = pageFromPin({
      id: enriched.id,
      runId: enriched.runId,
      headline: enriched.headline || 'Finding',
      support: enriched.support,
      bars: enriched.bars,
      op: enriched.op,
      deck: true,
      keepLive: true,
    });
    expect(page?.objects.map(obj => obj.kind)).toEqual(
      expect.arrayContaining(['chart', 'table'])
    );
    const labelled = labelledPageTableFromRunTables(document.tables, { op: document.op });
    expect(labelled?.rows.slice(1).map(row => row[0])).toEqual(labels);
  });
});
