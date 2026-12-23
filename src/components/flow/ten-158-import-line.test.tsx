/**
 * @jest-environment jsdom
 *
 * TEN-158 C6: the Import drop zone names the survey files the upload path accepts.
 * Fixtures: ft_sample.zsav and coffee.zsav.
 */
import { render, screen, waitFor } from '@testing-library/react';
import { ConnectSurveyDialog } from '@/components/flow/connect-survey-dialog';
import { isAcceptedUploadExtension } from '@/lib/accepted-upload-types';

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

describe('TEN-158 Import drop zone', () => {
  it('accepts the FT and Coffee compressed SPSS fixtures and names .zsav and .dta', async () => {
    expect(isAcceptedUploadExtension('ft_sample.zsav')).toBe(true);
    expect(isAcceptedUploadExtension('coffee.zsav')).toBe(true);
    render(
      <ConnectSurveyDialog
        open
        title="Import"
        onOpenChange={() => undefined}
        onPulled={() => undefined}
        onChooseFile={() => undefined}
      />
    );
    await waitFor(() => expect(screen.getByTestId('import-drop-zone')).toBeInTheDocument());
    const formats = screen.getByText(/\.sss\+\.asc/i);
    expect(formats.textContent).toMatch(/\.zsav/);
    expect(formats.textContent).toMatch(/\.dta/);
  });
});
