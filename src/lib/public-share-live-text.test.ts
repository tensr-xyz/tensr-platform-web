import { applyReportRefilter, withPublicReportLiveText } from '@/lib/public-share';
import { refreshPublicReportLiveText } from '@/lib/public-share-live-text';

function book(percent: number) {
  return {
    banner_columns: [
      { id: 'total', label: 'Total' },
      { id: 'market=A', label: 'Alpha' },
    ],
    rows: [
      {
        id: 'yes',
        label: 'Yes',
        cells: [
          { banner_id: 'total', percent },
          { banner_id: 'market=A', percent },
        ],
      },
    ],
  };
}

describe('refreshPublicReportLiveText (TEN-152 C2)', () => {
  it('updates a cell-bound live text when the run book changes', () => {
    const pages = [
      {
        id: 'p1',
        title: 'Reach',
        objects: [
          {
            id: 't1',
            kind: 'table',
            run_id: 'run-a',
          },
          {
            id: 'live',
            kind: 'text',
            text: 'Top 14.2%',
            binding: {
              kind: 'cell',
              source_object_id: 't1',
              row_key: 'Yes',
              col_key: 'total',
              stat: 'percent',
              prefix: 'Top ',
              suffix: '%',
            },
          },
        ],
      },
    ];
    const before = refreshPublicReportLiveText(pages, { 'run-a': book(14.2) });
    expect(before[0]?.objects?.[1]?.text).toMatch(/14\.2/);
    const after = refreshPublicReportLiveText(pages, { 'run-a': book(69.0) });
    expect(after[0]?.objects?.[1]?.text).toMatch(/69/);
    expect(after[0]?.objects?.[1]?.text).not.toMatch(/14\.2/);
  });

  it('applyReportRefilter refreshes live text on the pages', () => {
    const report = {
      pages: [
        {
          id: 'p1',
          objects: [
            { id: 't1', kind: 'table', run_id: 'run-a' },
            {
              id: 'live',
              kind: 'text',
              text: 'Was 10%',
              binding: {
                kind: 'cell',
                run_id: 'run-a',
                row_key: 'Yes',
                col_key: 'total',
                stat: 'percent',
                prefix: '',
                suffix: '%',
              },
            },
          ],
        },
      ],
      runs: { 'run-a': book(10) },
      shared_count: 1,
      total_count: 1,
    };
    const next = applyReportRefilter(report, { runs: { 'run-a': book(42) }, hidden: {} });
    expect(next.report.pages?.[0]?.objects?.[1]?.text).toMatch(/42/);
  });

  it('All view re-resolves baked text from report.runs (matches editor cell)', () => {
    // Fails if: public All view keeps a stale baked % while the editor shows the bound cell.
    const report = {
      pages: [
        {
          id: 'p1',
          objects: [
            { id: 't1', kind: 'table', run_id: 'run-a' },
            {
              id: 'live',
              kind: 'text',
              text: '43.2%',
              binding: {
                kind: 'cell',
                source_object_id: 't1',
                row_key: 'Yes',
                col_key: 'Alpha',
                stat: 'percent',
              },
            },
          ],
        },
      ],
      runs: {
        'run-a': {
          banner_columns: [
            { id: 'total', label: 'Total' },
            { id: 'market=A', label: 'Alpha' },
          ],
          rows: [
            {
              id: 'yes',
              label: 'Yes',
              cells: [
                { banner_id: 'total', percent: 43.2 },
                { banner_id: 'market=A', percent: 14.2 },
              ],
            },
          ],
        },
      },
      shared_count: 1,
      total_count: 1,
    };
    const next = withPublicReportLiveText(report);
    expect(next.pages?.[0]?.objects?.[1]?.text).toMatch(/14\.2/);
    expect(next.pages?.[0]?.objects?.[1]?.text).not.toMatch(/43\.2/);
  });

  it('All view resolves three varied bindings from the same books', () => {
    const make = (row: string, col: string, baked: string) => ({
      id: `live-${row}-${col}`,
      kind: 'text' as const,
      text: baked,
      binding: {
        kind: 'cell',
        run_id: 'run-a',
        row_key: row,
        col_key: col,
        stat: 'percent',
      },
    });
    const report = {
      pages: [
        {
          id: 'p1',
          objects: [
            make('Yes', 'Total', '99%'),
            make('Yes', 'Alpha', '1%'),
            make('No', 'Total', '0%'),
          ],
        },
      ],
      runs: {
        'run-a': {
          banner_columns: [
            { id: 'total', label: 'Total' },
            { id: 'market=A', label: 'Alpha' },
          ],
          rows: [
            {
              id: 'yes',
              label: 'Yes',
              cells: [
                { banner_id: 'total', percent: 55.5 },
                { banner_id: 'market=A', percent: 12.0 },
              ],
            },
            {
              id: 'no',
              label: 'No',
              cells: [
                { banner_id: 'total', percent: 44.5 },
                { banner_id: 'market=A', percent: 88.0 },
              ],
            },
          ],
        },
      },
    };
    const next = withPublicReportLiveText(report);
    const texts = (next.pages?.[0]?.objects || []).map(obj => String(obj.text || ''));
    expect(texts[0]).toMatch(/55\.5/);
    expect(texts[1]).toMatch(/12/);
    expect(texts[2]).toMatch(/44\.5/);
  });

  it('QA 17 Dec published Reach overview updates a tableSpecId-only live value and does not paint a bare base n', () => {
    // Exact published FT payload shape: live run bound only by table_spec_id,
    // page table keyed by run_id, books keyed by run_id. Baked 14.2% is the
    // stuck editor value. All-view book is 43.2%; a country pick is 69.2%.
    const specId = '27eb02dc4a7a3b5fecd9838fc5e9f777';
    const runId = 'a3041d4f-d259-46cf-a7da-99e7df685d39';
    const pages = [
      {
        id: 'reach',
        title: 'Reach overview',
        objects: [
          {
            id: 'obj-3e1a23fd14',
            kind: 'table',
            run_id: runId,
          },
          {
            id: 'obj-94812b1fd2',
            kind: 'text',
            text: 'Top 14.2% two box is among readers x',
            runs: [
              { text: 'Top ' },
              {
                text: '14.2%',
                binding: {
                  kind: 'cell',
                  table_spec_id: specId,
                  row_key: 'Financial Times',
                  col_key: 'Total',
                  stat: 'percent',
                },
              },
              { text: ' two box is among readers x' },
            ],
          },
          {
            id: 'obj-qvb7fi1ctc',
            kind: 'text',
            text: 'Sample size',
            binding: {
              kind: 'sample_size',
              source_object_id: 'obj-3e1a23fd14',
              run_id: runId,
              pin_id: `pin-${runId}`,
            },
          },
        ],
      },
    ];
    const book = (percent: number, unweighted: number, weighted: number) => ({
      result: {
        base_footer: `Base: answered · ${weighted.toLocaleString('en-GB')} weighted (unweighted ${unweighted.toLocaleString('en-GB')})`,
        banner_columns: [
          {
            id: 'total',
            label: 'Total',
            bases: { unweighted_n: unweighted, weighted_n: weighted },
          },
        ],
        rows: [
          {
            id: 'ft',
            label: 'Financial Times',
            cells: [{ banner_id: 'total', percent }],
          },
        ],
      },
    });

    const allView = refreshPublicReportLiveText(pages, {
      [runId]: book(43.17608994968439, 4875, 6522467),
    });
    const live = allView[0]?.objects?.find(obj => obj.id === 'obj-94812b1fd2');
    const base = allView[0]?.objects?.find(obj => obj.id === 'obj-qvb7fi1ctc');
    expect(live?.text || '').toMatch(/43\.2%/);
    expect(live?.text || '').not.toMatch(/14\.2%/);
    expect(live?.runs?.[1]?.text || '').toMatch(/43\.2%/);
    expect(String(base?.text || '')).not.toBe('4875');
    expect(String(base?.text || '')).not.toBe('4,875');
    expect(String(base?.text || '')).toMatch(/Base:/);
    expect(String(base?.text || '')).toMatch(/4,?875/);

    const uk = refreshPublicReportLiveText(pages, {
      [runId]: book(69.19480962420033, 946, 548637),
    });
    const ukLive = uk[0]?.objects?.find(obj => obj.id === 'obj-94812b1fd2');
    expect(ukLive?.text || '').toMatch(/69\.2%/);
    expect(ukLive?.text || '').not.toMatch(/14\.2%/);
    expect(ukLive?.text || '').not.toMatch(/43\.2%/);
  });

  it('refreshes mid-sentence runs with bindings', () => {
    const pages = [
      {
        id: 'p1',
        objects: [
          {
            id: 'live',
            kind: 'text',
            text: 'Top14.2%among',
            runs: [
              { text: 'Top' },
              {
                text: '14.2%',
                binding: {
                  kind: 'cell',
                  run_id: 'run-a',
                  row_key: 'Yes',
                  col_key: 'total',
                  stat: 'percent',
                  suffix: '%',
                },
              },
              { text: 'among' },
            ],
          },
        ],
      },
    ];
    const after = refreshPublicReportLiveText(pages, { 'run-a': book(55.5) });
    const runs = after[0]?.objects?.[0]?.runs || [];
    expect(runs[1]?.text).toMatch(/55/);
  });
});
