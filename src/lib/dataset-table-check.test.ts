import { checkDatasetTables } from './dataset-data-ops';

jest.mock('@/lib/flow-api', () => ({ flowJson: jest.fn() }));

import { flowJson } from '@/lib/flow-api';

const mockedFlowJson = flowJson as jest.MockedFunction<typeof flowJson>;

describe('checkDatasetTables', () => {
  beforeEach(() => mockedFlowJson.mockReset());

  it('starts a table-check job and returns the finished report', async () => {
    const report = {
      n_tables: 1,
      ok: true,
      summary: { matched: 2, differs: 0, cant_tell: 0, rounding: 0 },
      cause_labels: { matched: 'Matched' },
      tables: [
        {
          title: 'Region by Brand',
          ok: true,
          summary: { matched: 2, differs: 0, cant_tell: 0, rounding: 0 },
          cells: [
            {
              stub_label: 'North',
              banner_label: 'A',
              uploaded: { percent: 50 },
              expected: { percent: 50 },
              status: 'matched',
              cause: 'matched',
              cause_label: 'Matched',
            },
          ],
        },
      ],
    };
    mockedFlowJson
      .mockResolvedValueOnce({ job_id: 'job-1', status: 'pending' })
      .mockResolvedValueOnce({ job_id: 'job-1', status: 'done', result: report });

    const result = await checkDatasetTables('ds-1', {
      tables: [
        {
          title: 'Region by Brand',
          cells: [{ stub_label: 'North', banner_label: 'A', percent: 50 }],
        },
      ],
      stub_column: 'region',
      banner_column: 'brand',
    });

    expect(result.ok).toBe(true);
    expect(result.tables[0]?.cells[0]?.cause_label).toBe('Matched');
    expect(mockedFlowJson.mock.calls[0][0]).toBe('/datasets/ds-1/table-check');
    expect(mockedFlowJson.mock.calls[1][0]).toBe('/datasets/ds-1/jobs/job-1');
  });
});
