/**
 * @jest-environment jsdom
 */
import { render, screen, fireEvent } from '@testing-library/react';
import { ProjectImportDialog } from '@/components/flow/project-import-dialog';

jest.mock('@/components/flow/connect-survey-dialog', () => ({
  ConnectSurveyDialog: ({
    open,
    title,
    footerSlot,
  }: {
    open: boolean;
    title?: string;
    footerSlot?: React.ReactNode;
  }) =>
    open ? (
      <div role="dialog" aria-label={title || 'Add data'}>
        <h2>{title}</h2>
        {footerSlot}
      </div>
    ) : null,
}));

jest.mock('@/utils/auth', () => ({
  getStytchBearerForTensrApi: () => 'token',
}));

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(async () => ({
    dataset_id: 'ds-new',
    n_ops: 2,
    n_unsupported: 1,
    unsupported: [{ code: 'BEGIN PROGRAM' }],
  })),
}));

describe('ProjectImportDialog', () => {
  it('opens as Import from the project header path', () => {
    render(
      <ProjectImportDialog
        open
        onOpenChange={() => undefined}
        datasetId="ds-1"
        onImported={() => undefined}
      />
    );
    expect(screen.getByRole('dialog', { name: 'Import' })).toBeInTheDocument();
    expect(screen.getByTestId('import-paste-sps')).toBeInTheDocument();
  });

  it('switches to SPSS paste and applies as a new version', async () => {
    const onImported = jest.fn();
    render(
      <ProjectImportDialog
        open
        onOpenChange={() => undefined}
        datasetId="ds-1"
        onImported={onImported}
      />
    );
    fireEvent.click(screen.getByTestId('import-paste-sps'));
    expect(screen.getByRole('heading', { name: /SPSS syntax/i })).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: "WEIGHT BY wt.\nVARIABLE LABELS sat 'Satisfaction'." },
    });
    fireEvent.click(screen.getByRole('button', { name: /Apply as new version/i }));
    expect(await screen.findByText(/Applied 2 commands/i)).toBeInTheDocument();
    expect(onImported).toHaveBeenCalled();
  });

  it('refuses paste when no data file is open', async () => {
    render(
      <ProjectImportDialog
        open
        onOpenChange={() => undefined}
        datasetId={null}
        onImported={() => undefined}
      />
    );
    fireEvent.click(screen.getByTestId('import-paste-sps'));
    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'WEIGHT BY wt.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Apply as new version/i }));
    expect(await screen.findByText(/Open a data file first/i)).toBeInTheDocument();
  });
});
