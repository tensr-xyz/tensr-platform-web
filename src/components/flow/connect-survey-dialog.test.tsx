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
    expect(formats.textContent).toMatch(/\.sav/);
    expect(formats.textContent).toMatch(/\.zsav/);
    expect(formats.textContent).toMatch(/\.dta/);
    expect(formats.textContent).toMatch(/\.job/);
    expect(formats.textContent).toMatch(/\.sps/);
    expect(formats.textContent).toMatch(/\.mdd\+\.dzf/);
    expect(formats.textContent).toMatch(/\.qpack/);
    expect(formats.textContent).not.toMatch(/\.por/);
    expect(screen.queryByText(/UNICOM/i)).toBeNull();
    expect(screen.queryByText(/Dynata/i)).toBeNull();
    expect(FALLBACK_CONNECTORS.map(row => row.id)).not.toContain('unicom');
    expect(EXPORT_GUIDES.map(row => row.id)).not.toContain('dynata');
    fireEvent.click(screen.getByTestId('import-drop-zone'));
    expect(onChooseFile).toHaveBeenCalled();
  });

  it('does not list decided-out export-guide tools under Import', async () => {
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
    expect(screen.queryByText('QuestionPro')).toBeNull();
    expect(screen.queryByText('Google Forms')).toBeNull();
    expect(screen.queryByText('Alida Sparq')).toBeNull();
    expect(screen.queryByText(/Export a file from another tool/i)).toBeNull();
    expect(EXPORT_GUIDES).toEqual([]);
  });

  it.each([
    ['Import', 'Import', 'Qualtrics', 'Brand host'],
    ['Add data', 'Add data', 'SurveyMonkey', 'Access token'],
    ['Bring data in', 'Bring data in', 'Alchemer', 'API key'],
  ] as const)(
    'hides credential fields until a platform is clicked (%s → %s)',
    async (_label, title, platformLabel, fieldLabel) => {
      render(
        <ConnectSurveyDialog
          open
          title={title}
          onOpenChange={() => undefined}
          onPulled={() => undefined}
          onChooseFile={() => undefined}
        />
      );
      await waitFor(() => expect(screen.getByText(platformLabel)).toBeInTheDocument());
      expect(screen.queryByText('Brand host')).toBeNull();
      expect(screen.queryByText('Access token')).toBeNull();
      expect(screen.queryByLabelText(/Save login for this workspace/i)).toBeNull();
      expect(screen.queryByRole('button', { name: /List surveys/i })).toBeNull();

      fireEvent.click(screen.getByText(platformLabel));
      await waitFor(() => expect(screen.getByText(fieldLabel)).toBeInTheDocument());
      expect(screen.getByLabelText(/Save login for this workspace/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /List surveys/i })).toBeInTheDocument();
    }
  );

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
