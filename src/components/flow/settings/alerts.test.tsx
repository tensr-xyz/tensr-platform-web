/**
 * Settings → Alerts (TEN-175). Matches Paper "TEN-175 · Settings · Alerts".
 * check: Settings → Alerts → paste a Slack webhook and emails → Save / Send test;
 * toggle Broken derived variables.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SettingsAlerts } from './alerts';

jest.mock('@/lib/flow-api', () => ({ flowJson: jest.fn() }));
jest.mock('@/contexts/organisation-context', () => ({
  useOrganizationContext: jest.fn(),
}));

import { flowJson } from '@/lib/flow-api';
import { useOrganizationContext } from '@/contexts/organisation-context';

const mockedFlowJson = flowJson as jest.MockedFunction<typeof flowJson>;
const mockedOrg = useOrganizationContext as jest.MockedFunction<typeof useOrganizationContext>;

describe('SettingsAlerts', () => {
  beforeEach(() => {
    mockedFlowJson.mockReset();
    mockedOrg.mockReturnValue({
      activeOrganization: { id: 'org-1', name: 'Alerts Lab', role: 'owner' },
      isPersonalAccount: false,
      userOrganizations: [{ id: 'org-1', name: 'Alerts Lab', role: 'owner', isPersonal: false }],
    } as never);
  });

  it('loads destinations and saves Slack + email from the Alerts screen', async () => {
    mockedFlowJson.mockImplementation(async (path: string, init?: RequestInit) => {
      if (path === '/api/me') {
        return {
          user: { email: 'owner@lab.test' },
          active_organization: { id: 'org-1', role: 'owner' },
        };
      }
      if (
        path === '/api/organizations/org-1/alerts' &&
        (!init || !init.method || init.method === 'GET')
      ) {
        return {
          alerts: {
            slack_webhook_url: '',
            emails: [],
            notify_broken_variables: true,
          },
        };
      }
      if (path === '/api/organizations/org-1/alerts' && init?.method === 'PUT') {
        return { alerts: JSON.parse(String(init.body || '{}')) };
      }
      if (path === '/api/organizations/org-1/alerts/test') {
        return { ok: true, slack: true, email: true };
      }
      throw new Error(`unexpected ${path}`);
    });

    render(<SettingsAlerts />);

    await waitFor(() => {
      expect(screen.getByText('Incoming webhook URL')).toBeInTheDocument();
    });
    expect(screen.getByText('Recipients')).toBeInTheDocument();
    expect(screen.getByText('Broken derived variables')).toBeInTheDocument();
    expect(
      screen.getByText('Post to a channel when a derived variable breaks after a new wave.')
    ).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText('https://hooks.slack.com/services/…'), {
      target: { value: 'https://hooks.slack.com/services/T/B/SAVE' },
    });
    fireEvent.change(screen.getByPlaceholderText('ops@example.com, tracker@example.com'), {
      target: { value: 'ops@lab.test, tracker@lab.test' },
    });
    fireEvent.click(screen.getAllByRole('button', { name: 'Save' })[0]!);

    await waitFor(() => {
      expect(screen.getByText('Saved')).toBeInTheDocument();
    });
    const put = mockedFlowJson.mock.calls.find(
      call => call[0] === '/api/organizations/org-1/alerts' && call[1]?.method === 'PUT'
    );
    expect(put).toBeTruthy();
    expect(JSON.parse(String(put![1]?.body))).toMatchObject({
      slack_webhook_url: 'https://hooks.slack.com/services/T/B/SAVE',
      emails: ['ops@lab.test', 'tracker@lab.test'],
      notify_broken_variables: true,
    });
  });

  it('refuses a non-Slack webhook before calling the API', async () => {
    mockedFlowJson.mockImplementation(async (path: string) => {
      if (path === '/api/me') {
        return { user: {}, active_organization: { id: 'org-1', role: 'owner' } };
      }
      if (path === '/api/organizations/org-1/alerts') {
        return { alerts: { slack_webhook_url: '', emails: [], notify_broken_variables: true } };
      }
      throw new Error(`unexpected ${path}`);
    });

    render(<SettingsAlerts />);
    await waitFor(() => expect(screen.getByText('Incoming webhook URL')).toBeInTheDocument());

    fireEvent.change(screen.getByPlaceholderText('https://hooks.slack.com/services/…'), {
      target: { value: 'https://evil.example/hook' },
    });
    fireEvent.click(screen.getAllByRole('button', { name: 'Save' })[0]!);

    await waitFor(() => {
      expect(
        screen.getByText('Slack webhook must be an https://hooks.slack.com/services/… URL.')
      ).toBeInTheDocument();
    });
    expect(mockedFlowJson.mock.calls.some(call => call[1]?.method === 'PUT')).toBe(false);
  });

  it('sends a test after saving, and toggles broken-variable alerts off', async () => {
    mockedFlowJson.mockImplementation(async (path: string, init?: RequestInit) => {
      if (path === '/api/me') {
        return { user: {}, active_organization: { id: 'org-1', role: 'owner' } };
      }
      if (path === '/api/organizations/org-1/alerts' && init?.method === 'PUT') {
        return { alerts: JSON.parse(String(init.body || '{}')) };
      }
      if (path === '/api/organizations/org-1/alerts/test') {
        return { ok: true, slack: true, email: false };
      }
      if (path === '/api/organizations/org-1/alerts') {
        return {
          alerts: {
            slack_webhook_url: 'https://hooks.slack.com/services/T/B/X',
            emails: ['ops@lab.test'],
            notify_broken_variables: true,
          },
        };
      }
      throw new Error(`unexpected ${path}`);
    });

    render(<SettingsAlerts />);
    await waitFor(() =>
      expect(screen.getByLabelText('Broken derived variables')).toBeInTheDocument()
    );

    fireEvent.click(screen.getAllByRole('button', { name: 'Send test' })[0]!);
    await waitFor(() => {
      expect(screen.getByText(/Test sent to Slack/)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByLabelText('Broken derived variables'));
    await waitFor(() => {
      const puts = mockedFlowJson.mock.calls.filter(
        call => call[0] === '/api/organizations/org-1/alerts' && call[1]?.method === 'PUT'
      );
      expect(puts.length).toBeGreaterThan(0);
      const last = JSON.parse(String(puts[puts.length - 1]![1]?.body));
      expect(last.notify_broken_variables).toBe(false);
    });
  });
});
