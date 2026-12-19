/**
 * @jest-environment jsdom
 *
 * TEN-158 C3 QA 17 Dec 16:26: Apply closed the dialog and listed neither the
 * skipped FREQUENCIES / SAVE OUTFILE lines nor a failed COMPUTE. The summary
 * must name each skipped line and why, and the dialog must stay open so that
 * summary is visible.
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { ProjectImportDialog } from '@/components/flow/project-import-dialog';
import { flowJson } from '@/lib/flow-api';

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
  flowJson: jest.fn(),
}));

const mockedFlowJson = flowJson as jest.MockedFunction<typeof flowJson>;

describe('ProjectImportDialog SPSS summary (TEN-158 C3)', () => {
  it('lists skipped syntax lines and a failed COMPUTE, and stays open', async () => {
    mockedFlowJson.mockResolvedValue({
      dataset_id: 'ds-sps',
      n_ops: 6,
      n_unsupported: 3,
      unsupported: [
        {
          code: 'FREQUENCIES',
          command: 'FREQUENCIES VARIABLES=sat3',
          reason: 'Table commands are not applied as a new version.',
        },
        {
          code: 'UNKNOWN',
          command: "SAVE OUTFILE='x.sav'",
          reason: 'This command is not supported.',
        },
        { code: 'UNKNOWN', command: 'EXECUTE', reason: 'This command is not supported.' },
      ],
      notes: ['COMPUTE age_dec could not run (ValueError).'],
    });
    const onOpenChange = jest.fn();
    const onImported = jest.fn();
    render(
      <ProjectImportDialog
        open
        onOpenChange={onOpenChange}
        datasetId="ds-1"
        onImported={onImported}
      />
    );
    fireEvent.click(screen.getByTestId('import-paste-sps'));
    fireEvent.change(screen.getByRole('textbox'), {
      target: {
        value: [
          'RECODE sat (1,2=1) (3=2) (4,5=3) INTO sat3.',
          'COMPUTE age_dec = TRUNC(age/10)*10.',
          'FREQUENCIES VARIABLES=sat3.',
          "SAVE OUTFILE='x.sav'.",
          'EXECUTE.',
        ].join('\n'),
      },
    });
    fireEvent.click(screen.getByRole('button', { name: /Apply as new version/i }));

    const summary = await screen.findByTestId('sps-apply-summary');
    expect(summary).toHaveTextContent(/Applied 6 commands/i);
    expect(summary).toHaveTextContent(/FREQUENCIES VARIABLES=sat3/);
    expect(summary).toHaveTextContent(/SAVE OUTFILE='x.sav'/);
    expect(summary).toHaveTextContent(/EXECUTE/);
    expect(summary).toHaveTextContent(/COMPUTE age_dec could not run/i);
    expect(screen.getByRole('heading', { name: /SPSS syntax/i })).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    expect(onImported).toHaveBeenCalledWith(expect.objectContaining({ dataset_id: 'ds-sps' }));
  });
});
