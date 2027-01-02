/** TEN-206 C6: a filter rewrite asks the server for the filtered books and does not save. */
jest.mock('@/lib/flow-api', () => ({ flowJson: jest.fn() }));

import { flowJson } from '@/lib/flow-api';
import { normalizeReportDocument } from '@/lib/report-document';
import { rewriteCommentaryFromTables } from './live-text-rewrite';

const mockedFlowJson = flowJson as jest.MockedFunction<typeof flowJson>;
const document = normalizeReportDocument({});

describe('filter commentary rewrite', () => {
  it.each(['', 'country:uk', 'region:north'])(
    'sends report_filter %j and never saves',
    async reportFilter => {
      mockedFlowJson.mockResolvedValueOnce({ document, rewritten: [] });
      await rewriteCommentaryFromTables('ds', document, [], reportFilter);
      const body = JSON.parse(String(mockedFlowJson.mock.calls[0]?.[1]?.body || '{}')) as {
        report_filter?: string;
        save?: boolean;
      };
      expect(body.save).toBe(false);
      if (reportFilter) expect(body.report_filter).toBe(reportFilter);
      else expect(body.report_filter).toBeUndefined();
    }
  );
});
