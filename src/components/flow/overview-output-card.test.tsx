import { fireEvent, render, screen } from '@testing-library/react';
import { isOverviewOutput, OverviewOutputDownloads } from '@/components/flow/overview-output-card';

jest.mock('@/components/flow/survey-screens', () => ({
  downloadExport: jest.fn(async () => undefined),
}));

import { downloadExport } from '@/components/flow/survey-screens';

describe('OverviewOutputDownloads (TEN-206 C9)', () => {
  it('offers PPTX and PDF on one card for three titles', () => {
    for (const title of ['Audience overview · Readers', 'Audience overview · Buyers', 'Overview']) {
      const { unmount } = render(
        <OverviewOutputDownloads
          title={title}
          exportId={`pptx-${title}`}
          pdfExportId={`pdf-${title}`}
        />
      );
      expect(screen.getByTestId('overview-output-downloads')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: `Download PowerPoint for ${title}` }));
      expect(downloadExport).toHaveBeenCalledWith(
        `/exports/pptx-${title}`,
        expect.stringMatching(/\.pptx$/)
      );
      fireEvent.click(screen.getByRole('button', { name: `Download PDF for ${title}` }));
      expect(downloadExport).toHaveBeenCalledWith(
        `/exports/pdf-${title}`,
        expect.stringMatching(/\.pdf$/)
      );
      unmount();
    }
  });

  it('recognises audience_overview and ignores other ops', () => {
    expect(isOverviewOutput('audience_overview')).toBe(true);
    expect(isOverviewOutput('banner_table')).toBe(false);
    expect(isOverviewOutput('')).toBe(false);
  });
});
