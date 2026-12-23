/**
 * @jest-environment jsdom
 *
 * TEN-206 C9: one overview export is one Outputs card with PowerPoint and PDF.
 * The file name is the FT acceptance fixture ft_sample.zsav.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReportOutputs } from '@/components/flow/report-outputs';
import { outputKindLabel, outputRuns } from '@/components/flow/report-output-runs';

const flowJson = jest.fn();
const downloadExport = jest.fn(async () => undefined);

jest.mock('@/lib/flow-api', () => ({
  flowJson: (...args: unknown[]) => flowJson(...args),
}));

jest.mock('@/components/flow/survey-screens', () => ({
  downloadExport: (...args: unknown[]) => downloadExport(...args),
}));

jest.mock('@/hooks/api/use-project-data', () => ({
  useProjectOutputs: jest.fn(),
}));

jest.mock('@/components/flow/report-pins', () => ({
  useProjectPins: () => [],
  savePin: jest.fn(),
}));

const overviewCard = {
  id: 'overview:ft',
  op: 'audience_overview',
  title: 'Audience overview · US C-suite',
  created_at: '2026-12-23T14:00:00Z',
  status: 'complete',
  dataset_id: 'ds-ft',
  file: 'ft_sample.zsav',
  export_id: 'pptx-overview-ft',
  pdf_export_id: 'pdf-overview-ft',
};

describe('TEN-206 Outputs overview card', () => {
  beforeEach(() => {
    flowJson.mockReset();
    downloadExport.mockReset();
    downloadExport.mockResolvedValue(undefined);
    flowJson.mockResolvedValue({});
  });

  it('keeps the overview export ids on the single FT Outputs row', () => {
    const runs = outputRuns([overviewCard]);
    expect(runs).toHaveLength(1);
    expect(runs[0]?.file).toBe('ft_sample.zsav');
    expect(runs[0]?.exportId).toBe('pptx-overview-ft');
    expect(runs[0]?.pdfExportId).toBe('pdf-overview-ft');
    expect(outputKindLabel('audience_overview')).toBe('Audience overview');
  });

  it('shows one FT overview card with PowerPoint and PDF downloads', async () => {
    const { useProjectOutputs } = jest.requireMock('@/hooks/api/use-project-data') as {
      useProjectOutputs: jest.Mock;
    };
    useProjectOutputs.mockReturnValue({
      data: { runs: outputRuns([overviewCard]) },
      isError: false,
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <ReportOutputs projectId="proj-ft" files={[{ id: 'ds-ft', name: 'ft_sample.zsav' }]} />
      </QueryClientProvider>
    );
    expect((await screen.findAllByText(/Audience overview · US C-suite/i)).length).toBeGreaterThan(
      0
    );
    const pptx = await screen.findByRole('button', { name: /^PowerPoint$/i });
    const pdf = screen.getByRole('button', { name: /^PDF$/i });
    fireEvent.click(pptx);
    fireEvent.click(pdf);
    await waitFor(() => expect(downloadExport).toHaveBeenCalledTimes(2));
    expect(downloadExport).toHaveBeenCalledWith(
      '/exports/pptx-overview-ft',
      expect.stringMatching(/\.pptx$/i)
    );
    expect(downloadExport).toHaveBeenCalledWith(
      '/exports/pdf-overview-ft',
      expect.stringMatching(/\.pdf$/i)
    );
  });
});
