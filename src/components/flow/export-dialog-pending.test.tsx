/**
 * TEN-247: top-bar Export must open at once while the Report's file is still
 * being found. The dialog waits inside; it must not stay blank until the file
 * is known.
 */
import { render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { ExportDialog } from '@/components/flow/export-dialog';
import { runDocument } from '@/components/flow/run-document';
import { shouldMountExportDialog } from '@/lib/report-export-source';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(async () => ({})),
}));

jest.mock('@/components/flow/survey-screens', () => ({
  downloadExport: jest.fn(async () => undefined),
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
  ] as const)('shows Loading the Report pages… %s', async (_label, pending, datasetId) => {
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
    expect(screen.getByText('Loading the Report pages…')).toBeInTheDocument();
    expect(screen.queryByText(/The Report has no pages yet/i)).not.toBeInTheDocument();
    const exportBtn = screen.getByRole('button', { name: /Export \./i });
    expect(exportBtn).toBeDisabled();
  });
});
