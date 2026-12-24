/**
 * @jest-environment jsdom
 *
 * TEN-206 C9: one overview export is one Outputs card, with PPTX and PDF.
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
  id: 'overview:fam-reach',
  op: 'audience_overview',
  title: 'Audience overview · one per Country',
  created_at: '2026-12-17T12:00:00Z',
  status: 'complete',
  dataset_id: 'ds-ft',
  file: 'ft_demo.sav',
  export_id: 'pptx-overview-1',
  pdf_export_id: 'pdf-overview-1',
  overview: true,
};

function renderOutputs() {
  const { useProjectOutputs } = jest.requireMock('@/hooks/api/use-project-data') as {
    useProjectOutputs: jest.Mock;
  };
  useProjectOutputs.mockReturnValue({
    data: { runs: outputRuns([overviewCard]) },
    isError: false,
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ReportOutputs projectId="proj-ft" files={[{ id: 'ds-ft', name: 'ft_demo.sav' }]} />
    </QueryClientProvider>
  );
}

describe('Outputs overview card (TEN-206 C9)', () => {
  beforeEach(() => {
    flowJson.mockReset();
    downloadExport.mockReset();
    downloadExport.mockResolvedValue(undefined);
    flowJson.mockResolvedValue({});
  });

  it('keeps the overview export ids on the single Outputs row', () => {
    const runs = outputRuns([
      overviewCard,
      {
        id: 'run-banner',
        op: 'banner_table',
        title: 'Reach by market',
        created_at: '2026-12-17T11:00:00Z',
        status: 'complete',
      },
    ]);
    const overview = runs.filter(run => run.op === 'audience_overview');
    expect(overview).toHaveLength(1);
    expect(overview[0]?.exportId).toBe('pptx-overview-1');
    expect(overview[0]?.pdfExportId).toBe('pdf-overview-1');
    expect(outputKindLabel('audience_overview')).toBe('Audience overview');
  });

  it('shows one overview card with PowerPoint and PDF downloads', async () => {
    renderOutputs();
    const rows = await screen.findAllByRole('button', {
      name: /Audience overview · one per Country/i,
    });
    expect(rows).toHaveLength(1);
    expect(screen.getAllByText('Audience overview').length).toBeGreaterThan(0);

    const pptx = await screen.findByRole('button', { name: /^PowerPoint$/i });
    const pdf = screen.getByRole('button', { name: /^PDF$/i });
    fireEvent.click(pptx);
    fireEvent.click(pdf);
    await waitFor(() => expect(downloadExport).toHaveBeenCalledTimes(2));
    expect(downloadExport).toHaveBeenCalledWith(
      '/exports/pptx-overview-1',
      expect.stringMatching(/\.pptx$/i)
    );
    expect(downloadExport).toHaveBeenCalledWith(
      '/exports/pdf-overview-1',
      expect.stringMatching(/\.pdf$/i)
    );
    expect(flowJson).not.toHaveBeenCalledWith(
      '/datasets/analysis-runs/overview:fam-reach',
      expect.anything()
    );
  });
});
