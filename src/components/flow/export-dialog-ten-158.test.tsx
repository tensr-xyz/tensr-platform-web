/**
 * TEN-158 C5: Word and PowerPoint export the banner book when the Report is only a title page.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ExportDialog } from '@/components/flow/export-dialog';
import { runDocument } from '@/components/flow/run-document';
import { flowJson } from '@/lib/flow-api';

const exportBannerBookAndDownload = jest.fn(async () => ({
  exportId: 'ex-1',
  filename: 'coffee.docx',
}));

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
  fetchDatasetSchemaCounts: jest.fn(async () => ({ n_rows: 800, n_columns: 15 })),
}));

jest.mock('@/lib/banner-book-job', () => ({
  exportBannerBookAndDownload: (...args: unknown[]) => exportBannerBookAndDownload(...args),
}));

const emptyDoc = runDocument({
  title: 'Coffee',
  op: 'report',
  report: { summary: '', tables: [] },
});

describe('TEN-158 C5 banner book Word and PowerPoint', () => {
  beforeEach(() => {
    exportBannerBookAndDownload.mockClear();
    (flowJson as jest.Mock).mockImplementation(async (path: string, init?: RequestInit) => {
      if (String(path).includes('/report/document')) {
        return {
          has_document: true,
          document: {
            pages: [{ id: 'title', title: 'Page 1', objects: [{ kind: 'text', text: 'Coffee' }] }],
          },
        };
      }
      if (String(path).includes('/tables') && !init?.method) {
        return {
          specs: [
            { spec_id: 'spec-region', id: 'spec-region', label: 'Region', dataset_id: 'ds-coffee' },
          ],
        };
      }
      if (String(path).endsWith('/banner-books') && init?.method === 'POST') {
        return { book: { id: 'book-1' } };
      }
      return { specs: [] };
    });
  });

  it.each([
    ['Word', 'docx'],
    ['PowerPoint', 'pptx'],
  ] as const)('exports the saved Region table as %s', async (label, format) => {
    render(
      <ExportDialog
        kind="report"
        title="TEN-158 C5"
        document={emptyDoc}
        runIds={[]}
        datasetId="ds-coffee"
        projectId="proj-c5"
        onClose={() => undefined}
      />
    );
    await waitFor(() => expect(screen.getByText(label)).toBeTruthy());
    fireEvent.click(screen.getByText(label));
    fireEvent.click(screen.getByRole('button', { name: /Export/i }));
    await waitFor(() => expect(exportBannerBookAndDownload).toHaveBeenCalled());
    expect(exportBannerBookAndDownload.mock.calls[0][4]).toEqual(
      expect.objectContaining({ format })
    );
  });
});
