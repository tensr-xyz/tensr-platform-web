/**
 * @jest-environment jsdom
 */
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ConnectSurveyDialog } from '@/components/flow/connect-survey-dialog';
import { EXPORT_GUIDES } from '@/lib/export-guides';
import { FALLBACK_CONNECTORS } from '@/lib/survey-connectors';

jest.mock('@/utils/auth', () => ({
  getStytchBearerForTensrApi: () => 'token',
}));

jest.mock('@/lib/survey-connectors', () => {
  const actual = jest.requireActual('@/lib/survey-connectors');
  return {
    ...actual,
    fetchSurveyConnectors: jest.fn(async () => actual.FALLBACK_CONNECTORS),
    fetchSavedConnectorCredentials: jest.fn(async () => []),
  };
});

describe('ConnectSurveyDialog Import surface (TEN-158 C6)', () => {
  it('lists Triple-S, Dimensions, WinCross, Quantum, QPack and .sps from Import', async () => {
    const onChooseFile = jest.fn();
    render(
      <ConnectSurveyDialog
        open
        title="Import"
        onOpenChange={() => undefined}
        onPulled={() => undefined}
        onChooseFile={onChooseFile}
      />
    );
    await waitFor(() => expect(screen.getByTestId('import-drop-zone')).toBeInTheDocument());
    expect(screen.getByText(/Triple-S, Dimensions, and Q packages/i)).toBeInTheDocument();
    const formats = screen.getByText(/\.sss\+\.asc/i);
    expect(formats.textContent).toMatch(/\.job/);
    expect(formats.textContent).toMatch(/\.sps/);
    expect(formats.textContent).toMatch(/\.mdd\+\.dzf/);
    expect(formats.textContent).toMatch(/\.qpack/);
    expect(screen.queryByText(/UNICOM/i)).toBeNull();
    expect(screen.queryByText(/Dynata/i)).toBeNull();
    expect(FALLBACK_CONNECTORS.map(row => row.id)).not.toContain('unicom');
    expect(EXPORT_GUIDES.map(row => row.id)).not.toContain('dynata');
    fireEvent.click(screen.getByTestId('import-drop-zone'));
    expect(onChooseFile).toHaveBeenCalled();
  });

  it('keeps Add data wording when the title is not Import', async () => {
    render(
      <ConnectSurveyDialog
        open
        title="Add data"
        onOpenChange={() => undefined}
        onPulled={() => undefined}
        onChooseFile={() => undefined}
      />
    );
    await waitFor(() => expect(screen.getByTestId('import-drop-zone')).toBeInTheDocument());
    expect(screen.getByText(/Labels, codes and question structure/i)).toBeInTheDocument();
    expect(screen.queryByText(/UNICOM/i)).toBeNull();
  });
});
