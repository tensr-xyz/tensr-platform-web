/**
 * TEN-247: top-bar Export must open at once while the Report's file is still
 * being found. The dialog waits inside; it must not stay blank until the file
 * is known.
 * TEN-158 C6: once the in-use file id is known, one report/document GET — never
 * a fan-out across working versions.
 * TEN-158 C5: data formats stay enabled while Pages to include is still Loading.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';
import { ExportDialog } from '@/components/flow/export-dialog';
import { runDocument } from '@/components/flow/run-document';
import { inUseExportCandidates, shouldMountExportDialog } from '@/lib/report-export-source';
import { flowJson } from '@/lib/flow-api';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(async () => ({})),
  flowFetch: jest.fn(async () => ({ ok: true, json: async () => ({}) })),
}));

jest.mock('@/components/flow/survey-screens', () => ({
  downloadExport: jest.fn(async () => undefined),
}));

jest.mock('@/lib/dataset-data-export', () => ({
  exportDatasetFormat: jest.fn(async () => undefined),
  exportDatasetSavAndSps: jest.fn(async () => undefined),
  exportDatasetScripts: jest.fn(async () => undefined),
}));

jest.mock('@/lib/dataset-schema-fetch', () => ({
  fetchDatasetSchemaCounts: jest.fn(async () => ({ n_rows: 10, n_columns: 4 })),
}));

function renderDialog(ui: ReactElement) {
  return render(ui);
}

const emptyDoc = runDocument({
  title: 'Study',
  op: 'report',
  report: { summary: '', tables: [] },
});

describe('Export opens while the Report file is still being found (TEN-247)', () => {
  it.each([
    [{ exportOpen: true, projectId: 'p1' }, true],
    [{ exportOpen: true, projectId: 'proj-wave-2' }, true],
    [{ exportOpen: true, projectId: '' }, false],
    [{ exportOpen: true, projectId: null }, false],
    [{ exportOpen: false, projectId: 'p1' }, false],
  ] as const)(
    'mounts the dialog from the top bar without waiting for the file: %j → %s',
    (args, want) => {
      expect(shouldMountExportDialog(args.exportOpen, args.projectId)).toBe(want);
    }
  );

  it.each([
    ['while the file is still unknown', true, undefined],
    ['with no dataset id yet', true, ''],
    ['after a blank pick finishes (still pending)', true, null],
  ] as const)('shows Loading report %s', async (_label, pending, datasetId) => {
    renderDialog(
      <ExportDialog
        kind="report"
        title="Habits study"
        document={emptyDoc}
        runIds={[]}
        datasetId={datasetId ?? undefined}
        datasetPending={pending}
        projectId="proj-1"
        onClose={() => undefined}
      />
    );
    expect(screen.getByRole('heading', { name: 'Export report' })).toBeInTheDocument();
    expect(screen.getByText('Loading report')).toBeInTheDocument();
    expect(screen.queryByText(/The Report has no pages yet/i)).not.toBeInTheDocument();
    const exportBtn = screen.getByRole('button', { name: /Export \./i });
    expect(exportBtn).toBeDisabled();
  });

  it.each([
    ['ds-in-use', 'Coffee wave'],
    ['ds-live-file', 'Habits study'],
    ['file-with-31-versions', 'Tracker'],
  ] as const)('loads Report pages from the in-use file only (%s)', async (datasetId, title) => {
    const flow = flowJson as jest.Mock;
    flow.mockImplementation(async (path: string) => {
      if (String(path).includes('/report/document')) {
        return {
          has_document: true,
          document: {
            pages: [
              {
                id: 'p1',
                title: 'Study intro',
                section: 'Executive summary',
                objects: [
                  {
                    kind: 'text',
                    text: '• Finding one across the sample\n• Finding two with a longer line',
                  },
                ],
              },
              {
                id: 'p2',
                title: 'Where people live',
                section: 'Insights',
                objects: [{ table_spec_id: 'spec-region' }],
              },
            ],
          },
        };
      }
      return {};
    });
    // Many sibling versions must never become export candidates.
    const siblings = Array.from({ length: 31 }, (_, i) => `v${i}`);
    expect(inUseExportCandidates(datasetId)).toEqual([datasetId]);
    expect(inUseExportCandidates(datasetId)).not.toEqual(expect.arrayContaining(siblings));

    renderDialog(
      <ExportDialog
        kind="report"
        title={title}
        document={emptyDoc}
        runIds={[]}
        datasetId={datasetId}
        datasetPending={false}
        projectId="proj-1"
        onClose={() => undefined}
      />
    );

    await waitFor(() => expect(screen.queryByText('Loading report')).not.toBeInTheDocument());
    expect(screen.getByText(/Where people live/i)).toBeInTheDocument();
    const documentGets = flow.mock.calls.filter(
      call =>
        String(call[0]).includes('/report/document') &&
        (!call[1]?.method || call[1].method === 'GET')
    );
    expect(documentGets).toHaveLength(1);
    expect(String(documentGets[0][0])).toBe(`/datasets/${datasetId}/report/document`);
    expect(documentGets.every(call => !siblings.some(id => String(call[0]).includes(id)))).toBe(
      true
    );
  });
});

describe('Export data formats while Pages still Loading (TEN-158 C5)', () => {
  it.each([
    [/Data for SPSS/i, /Export SPSS data/i],
    [/Data for Stata/i, /Export Stata data/i],
    [/R, Python and SPSS scripts/i, /Export scripts/i],
    [/Respondent data with labels/i, /Export \.csv/i],
  ] as const)('%s stays enabled while report pages hang', async (formatLabel, exportName) => {
    const flow = flowJson as jest.Mock;
    flow.mockImplementation(
      () =>
        new Promise(() => {
          /* hang report/document so Pages stays on Loading */
        })
    );
    renderDialog(
      <ExportDialog
        kind="report"
        title="Coffee QA r21"
        document={emptyDoc}
        runIds={[]}
        datasetId="ds-coffee"
        datasetPending={false}
        projectId="proj-coffee"
        onClose={() => undefined}
      />
    );
    expect(screen.getByText('Loading report')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: formatLabel }));
    const exportBtn = screen.getByRole('button', { name: exportName });
    expect(exportBtn).not.toBeDisabled();
  });
});
