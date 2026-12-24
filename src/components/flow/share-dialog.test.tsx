import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { clearSessionMe } from '@/lib/session-me-cache';
import { ShareDialog } from './share-dialog';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn((path: string) => {
    if (path === '/api/me') {
      return Promise.resolve({ active_organization: { id: 'org-1' } });
    }
    if (path.includes('/members') && path.includes('/projects/')) {
      return Promise.resolve({ members: [] });
    }
    if (path.includes('/organizations/')) {
      return Promise.resolve({ members: [], invitations: [] });
    }
    if (path.includes('/shares')) {
      return Promise.resolve({ shares: [] });
    }
    return Promise.resolve({});
  }),
}));

function renderShare(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe('ShareDialog', () => {
  beforeEach(() => {
    clearSessionMe();
    window.HTMLElement.prototype.scrollIntoView = jest.fn();
  });

  it('shows Anyone with the link and Share one output only', async () => {
    renderShare(
      <ShareDialog projectId="p1" projectName="Brand tracker" onClose={() => undefined} />
    );
    expect(await screen.findByText('Share Brand tracker')).toBeInTheDocument();
    expect(screen.getByText('Anyone with the link')).toBeInTheDocument();
    expect(screen.getByText('Share one output only')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Choose' })).toBeInTheDocument();
  });

  it('offers signed-in and anonymous link modes when a project link is on', async () => {
    const { flowJson } = jest.requireMock('@/lib/flow-api') as {
      flowJson: jest.Mock;
    };
    flowJson.mockImplementation((path: string) => {
      if (path === '/api/me') {
        return Promise.resolve({ active_organization: { id: 'org-1', name: 'Acme' } });
      }
      if (path.includes('/members') && path.includes('/projects/')) {
        return Promise.resolve({ members: [] });
      }
      if (path.includes('/organizations/')) {
        return Promise.resolve({ members: [], invitations: [] });
      }
      if (path.includes('/overview')) {
        return Promise.resolve({ report: { pages: [] } });
      }
      if (path.includes('/shares')) {
        return Promise.resolve({
          shares: [
            {
              id: 'share-1',
              token: 'tok-abc',
              kind: 'project_link',
              access: 'anonymous',
              password_required: false,
            },
          ],
        });
      }
      return Promise.resolve({});
    });

    renderShare(
      <ShareDialog projectId="p1" projectName="Brand tracker" onClose={() => undefined} />
    );
    expect(await screen.findByRole('radiogroup', { name: 'Link access' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Anyone, no sign-in/ })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Signed-in people in Acme/ })).toBeInTheDocument();
    expect(screen.getByText(/Expires: never/)).toBeInTheDocument();
  });

  it('offers Can ask between Can view and Can edit', async () => {
    renderShare(
      <ShareDialog projectId="p1" projectName="Brand tracker" onClose={() => undefined} />
    );
    expect(await screen.findByText('Share Brand tracker')).toBeInTheDocument();
    const copy = document.querySelector('.share-roles')?.textContent || '';
    expect(copy.indexOf('Can edit')).toBeGreaterThanOrEqual(0);
    expect(copy.indexOf('Can ask')).toBeGreaterThan(copy.indexOf('Can edit'));
    expect(copy.indexOf('Can view')).toBeGreaterThan(copy.indexOf('Can ask'));
    expect(screen.getByText(/Can ask · ask questions and download answers/)).toBeInTheDocument();
    expect(screen.getByText(/always use the project's weight/)).toBeInTheDocument();
  });

  it('lists pending project invites with role, resend and revoke', async () => {
    const { flowJson } = jest.requireMock('@/lib/flow-api') as {
      flowJson: jest.Mock;
    };
    flowJson.mockImplementation((path: string) => {
      if (path === '/api/me') {
        return Promise.resolve({ active_organization: { id: 'org-1', name: 'Acme' } });
      }
      if (path.includes('/members') && path.includes('/projects/')) {
        return Promise.resolve({
          members: [{ user_id: 'owner-1', role: 'owner' }],
        });
      }
      if (path.includes('/organizations/') && path.includes('/members')) {
        return Promise.resolve({
          members: [{ user_id: 'owner-1', email: 'owner@example.com', display_name: 'Owner' }],
        });
      }
      if (path.includes('/invitations') && !path.includes('resend')) {
        return Promise.resolve({
          invitations: [
            {
              id: 'inv-1',
              email: 'asker@example.com',
              status: 'PENDING',
              token: 'tok-ask',
              project_id: 'p1',
              project_role: 'asker',
              created_at: new Date().toISOString(),
              email_status: 'sent',
            },
            {
              id: 'inv-other',
              email: 'other@example.com',
              status: 'PENDING',
              token: 'tok-other',
              project_id: 'other-project',
              project_role: 'viewer',
            },
            {
              id: 'inv-legacy',
              email: 'legacy@example.com',
              status: 'pending',
              token: 'tok-legacy',
            },
          ],
        });
      }
      if (path.includes('/shares')) {
        return Promise.resolve({ shares: [] });
      }
      return Promise.resolve({});
    });

    renderShare(
      <ShareDialog projectId="p1" projectName="Brand tracker" onClose={() => undefined} />
    );
    expect(await screen.findByText('asker@example.com')).toBeInTheDocument();
    expect(screen.getByText('Pending')).toBeInTheDocument();
    expect(screen.getAllByText('Can ask').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Resend' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Revoke' })).toBeInTheDocument();
    expect(screen.getByText(/People with access · 2/)).toBeInTheDocument();
    expect(screen.queryByText('other@example.com')).not.toBeInTheDocument();
    expect(screen.queryByText('legacy@example.com')).not.toBeInTheDocument();
  });

  it('posts project_id and project_role when inviting by email', async () => {
    const { flowJson } = jest.requireMock('@/lib/flow-api') as {
      flowJson: jest.Mock;
    };
    const calls: { path: string; init?: RequestInit }[] = [];
    flowJson.mockImplementation((path: string, init?: RequestInit) => {
      calls.push({ path, init });
      if (path === '/api/me') {
        return Promise.resolve({ active_organization: { id: 'org-1' } });
      }
      if (path.includes('/members') && path.includes('/projects/')) {
        return Promise.resolve({ members: [] });
      }
      if (path.includes('/organizations/') && path.includes('/members')) {
        return Promise.resolve({ members: [] });
      }
      if (path.includes('/invitations') && init?.method === 'POST') {
        return Promise.resolve({
          invitation: {
            id: 'inv-new',
            email: 'new@example.com',
            status: 'PENDING',
            token: 'tok-new',
            project_id: 'p1',
            project_role: 'asker',
            email_status: 'sent',
          },
        });
      }
      if (path.includes('/invitations')) {
        return Promise.resolve({ invitations: [] });
      }
      if (path.includes('/shares')) {
        return Promise.resolve({ shares: [] });
      }
      return Promise.resolve({});
    });

    renderShare(
      <ShareDialog projectId="p1" projectName="Brand tracker" onClose={() => undefined} />
    );
    const email = await screen.findByLabelText('Email');
    fireEvent.change(email, { target: { value: 'new@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Invite' }));

    await waitFor(() => {
      const inviteCall = calls.find(
        call =>
          call.path.includes('/organizations/org-1/invitations') && call.init?.method === 'POST'
      );
      expect(inviteCall).toBeTruthy();
      const body = JSON.parse(String(inviteCall?.init?.body || '{}')) as Record<string, string>;
      expect(body).toMatchObject({
        email: 'new@example.com',
        role: 'member',
        project_id: 'p1',
        project_role: 'asker',
      });
    });
  });

  it.each([
    'An error occurred (AccessDeniedException) when calling the SendEmail operation: User: arn:aws:sts::970547354308:assumed-role/dev-AuthStack-AuthLambdaServiceRole/dev-tensr-auth is not authorized to perform: ses:SendEmail on resource: arn:aws:ses:us-east-1:970547354308:configuration-set/my-first-configuration-set',
    'MessageRejected: Email address is not verified. Identity arn:aws:ses:eu-west-1:1:identity/x',
    'Throttling: Maximum sending rate exceeded.',
  ])('surfaces a plain invite-email failure and never raw AWS text %#', async rawError => {
    const { flowJson } = jest.requireMock('@/lib/flow-api') as {
      flowJson: jest.Mock;
    };
    flowJson.mockImplementation((path: string, init?: RequestInit) => {
      if (path === '/api/me') {
        return Promise.resolve({ active_organization: { id: 'org-1' } });
      }
      if (path.includes('/members') && path.includes('/projects/')) {
        return Promise.resolve({ members: [] });
      }
      if (path.includes('/organizations/') && path.includes('/members')) {
        return Promise.resolve({ members: [] });
      }
      if (path.includes('/invitations') && init?.method === 'POST') {
        return Promise.resolve({
          invitation: {
            id: 'inv-fail',
            email: 'fail@example.com',
            status: 'PENDING',
            token: 'tok-fail',
            project_id: 'p1',
            project_role: 'asker',
            email_status: 'failed',
            email_error: rawError,
          },
        });
      }
      if (path.includes('/invitations')) {
        return Promise.resolve({
          invitations: [
            {
              id: 'inv-fail',
              email: 'fail@example.com',
              status: 'PENDING',
              token: 'tok-fail',
              project_id: 'p1',
              project_role: 'asker',
              created_at: new Date().toISOString(),
              email_status: 'failed',
              email_error: rawError,
            },
          ],
        });
      }
      if (path.includes('/shares')) {
        return Promise.resolve({ shares: [] });
      }
      return Promise.resolve({});
    });

    renderShare(
      <ShareDialog projectId="p1" projectName="Brand tracker" onClose={() => undefined} />
    );
    const email = await screen.findByLabelText('Email');
    fireEvent.change(email, { target: { value: 'fail@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Invite' }));

    expect(
      await screen.findByText(
        /We couldn't send the email\. They can still join by signing in with this address\./
      )
    ).toBeInTheDocument();
    expect(screen.queryByText(/arn:aws|AccessDeniedException|assumed-role/i)).toBeNull();
  });

  it('shows published link settings when a project link exists', async () => {
    const { flowJson } = jest.requireMock('@/lib/flow-api') as {
      flowJson: jest.Mock;
    };
    flowJson.mockImplementation((path: string) => {
      if (path === '/api/me') {
        return Promise.resolve({ active_organization: { id: 'org-1' } });
      }
      if (path.includes('/members') && path.includes('/projects/')) {
        return Promise.resolve({ members: [] });
      }
      if (path.includes('/organizations/')) {
        return Promise.resolve({ members: [], invitations: [] });
      }
      if (path.includes('/shares')) {
        return Promise.resolve({
          shares: [
            {
              id: 'share-1',
              token: 'tok-abc',
              kind: 'project_link',
              password_required: false,
            },
          ],
        });
      }
      return Promise.resolve({});
    });

    renderShare(
      <ShareDialog projectId="p1" projectName="Brand tracker" onClose={() => undefined} />
    );
    expect(await screen.findByText('Published link settings')).toBeInTheDocument();
    expect(screen.getByLabelText('Password protect')).toBeInTheDocument();
    expect(screen.getByLabelText('Embed code')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy embed' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Unpublish' })).toBeInTheDocument();
    expect(screen.getByText('Viewers can change filters')).toBeInTheDocument();
    expect(screen.getByText('Not opened yet')).toBeInTheDocument();
  });

  it('shows how often the published link was opened and whether viewers can filter', async () => {
    const { flowJson } = jest.requireMock('@/lib/flow-api') as {
      flowJson: jest.Mock;
    };
    flowJson.mockImplementation((path: string) => {
      if (path === '/api/me') {
        return Promise.resolve({ active_organization: { id: 'org-1' } });
      }
      if (path.includes('/members') && path.includes('/projects/')) {
        return Promise.resolve({ members: [] });
      }
      if (path.includes('/organizations/')) {
        return Promise.resolve({ members: [], invitations: [] });
      }
      if (path.includes('/shares')) {
        return Promise.resolve({
          shares: [
            {
              id: 'share-1',
              token: 'tok-abc',
              kind: 'project_link',
              password_required: true,
              viewer_controls: [{ label: 'Region' }, { label: 'Age group' }],
              usage: { opens: 12, embedded_opens: 5, last_opened_at: new Date().toISOString() },
            },
          ],
        });
      }
      return Promise.resolve({});
    });

    renderShare(
      <ShareDialog projectId="p1" projectName="Brand tracker" onClose={() => undefined} />
    );
    expect(await screen.findByText('Live')).toBeInTheDocument();
    expect(screen.getByLabelText('Link usage').textContent).toBe(
      'Opened 12 times · 0 unique viewers · 5 embedded · last just now'
    );
    expect(screen.getByLabelText('Usage note').textContent).toMatch(/every open/i);
    expect(screen.getByText('On')).toBeInTheDocument();
    expect(screen.getByText('On the shared page: Region, Age group')).toBeInTheDocument();
    expect((screen.getByLabelText('Embed code') as HTMLTextAreaElement).value).toContain(
      '/s/tok-abc?embed=1'
    );
    expect(screen.getByRole('button', { name: 'Duplicate' })).toBeInTheDocument();
  });

  it('lists Groups the published page will show from saved option_filters (TEN-152 C2)', async () => {
    const { flowJson } = jest.requireMock('@/lib/flow-api') as {
      flowJson: jest.Mock;
    };
    flowJson.mockImplementation((path: string) => {
      if (path === '/api/me') {
        return Promise.resolve({ active_organization: { id: 'org-1' } });
      }
      if (path.includes('/members') && path.includes('/projects/')) {
        return Promise.resolve({ members: [] });
      }
      if (path.includes('/organizations/')) {
        return Promise.resolve({ members: [], invitations: [] });
      }
      if (path.includes('/shares')) {
        return Promise.resolve({
          shares: [
            {
              id: 'share-g',
              token: 'tok-groups',
              kind: 'project_link',
              password_required: false,
              viewer_controls: [
                {
                  id: 'groups',
                  type: 'dropdown',
                  label: 'Groups',
                  values: ['north|lead', 'south|lead'],
                  value_labels: {
                    'north|lead': 'North Lead',
                    'south|lead': 'South Lead',
                  },
                  option_filters: {
                    'north|lead': [
                      { column: 'market', op: 'equals', value: 'north' },
                      { column: 'role', op: 'equals', value: 'lead' },
                    ],
                    'south|lead': [
                      { column: 'market', op: 'equals', value: 'south' },
                      { column: 'role', op: 'equals', value: 'lead' },
                    ],
                  },
                },
              ],
              usage: { opens: 0, embedded_opens: 0, last_opened_at: null },
            },
          ],
        });
      }
      return Promise.resolve({});
    });

    renderShare(
      <ShareDialog projectId="p1" projectName="Brand tracker" onClose={() => undefined} />
    );
    const list = await screen.findByLabelText('Groups on the published page');
    expect(list.textContent).toContain('North Lead');
    expect(list.textContent).toContain('South Lead');
    expect(list.textContent).toContain('(All)');
    expect(list.textContent).not.toMatch(/market × role/);
  });

  it('always shows a Time per page section even before any timed open', async () => {
    const { flowJson } = jest.requireMock('@/lib/flow-api') as {
      flowJson: jest.Mock;
    };
    flowJson.mockImplementation((path: string) => {
      if (path === '/api/me') {
        return Promise.resolve({ active_organization: { id: 'org-1' } });
      }
      if (path.includes('/members') && path.includes('/projects/')) {
        return Promise.resolve({ members: [] });
      }
      if (path.includes('/organizations/')) {
        return Promise.resolve({ members: [], invitations: [] });
      }
      if (path.includes('/shares')) {
        return Promise.resolve({
          shares: [
            {
              id: 'share-1',
              token: 'tok-abc',
              kind: 'project_link',
              usage: {
                opens: 5,
                unique_viewers: 0,
                last_opened_at: new Date().toISOString(),
              },
            },
          ],
        });
      }
      return Promise.resolve({});
    });

    renderShare(
      <ShareDialog projectId="p1" projectName="Brand tracker" onClose={() => undefined} />
    );
    expect(await screen.findByLabelText('Link usage')).toHaveTextContent(
      /Opened 5 times · 0 unique viewers/
    );
    expect(screen.getByLabelText('Time per page')).toBeInTheDocument();
    expect(screen.getByText(/No page time yet/i)).toBeInTheDocument();
  });

  it('lists time per page and unique viewers on the usage line', async () => {
    const { flowJson } = jest.requireMock('@/lib/flow-api') as {
      flowJson: jest.Mock;
    };
    flowJson.mockImplementation((path: string) => {
      if (path === '/api/me') {
        return Promise.resolve({ active_organization: { id: 'org-1' } });
      }
      if (path.includes('/members') && path.includes('/projects/')) {
        return Promise.resolve({ members: [] });
      }
      if (path.includes('/organizations/')) {
        return Promise.resolve({ members: [], invitations: [] });
      }
      if (path.includes('/shares')) {
        return Promise.resolve({
          shares: [
            {
              id: 'share-1',
              token: 'tok-abc',
              kind: 'project_link',
              usage: {
                opens: 6,
                unique_viewers: 2,
                page_seconds_total: 108,
                page_seconds: { 'page-1': 60, overview: 48 },
                last_opened_at: new Date().toISOString(),
              },
            },
          ],
        });
      }
      return Promise.resolve({});
    });

    renderShare(
      <ShareDialog projectId="p1" projectName="Brand tracker" onClose={() => undefined} />
    );
    expect(await screen.findByLabelText('Link usage')).toHaveTextContent(
      /2 unique viewers.*1m 48s on pages/
    );
    expect(screen.getByLabelText('Time per page')).toBeInTheDocument();
    expect(screen.getByText('Page 1')).toBeInTheDocument();
    expect(screen.getByText('1m')).toBeInTheDocument();
  });

  it('shows page titles and one readable duration, never raw ids or dual units', async () => {
    const { flowJson } = jest.requireMock('@/lib/flow-api') as {
      flowJson: jest.Mock;
    };
    flowJson.mockImplementation((path: string) => {
      if (path === '/api/me') {
        return Promise.resolve({ active_organization: { id: 'org-1' } });
      }
      if (path.includes('/members') && path.includes('/projects/')) {
        return Promise.resolve({ members: [] });
      }
      if (path.includes('/organizations/')) {
        return Promise.resolve({ members: [], invitations: [] });
      }
      if (path.includes('/shares')) {
        return Promise.resolve({
          shares: [
            {
              id: 'share-1',
              token: 'tok-abc',
              kind: 'project_link',
              usage: {
                opens: 7,
                unique_viewers: 2,
                page_seconds_total: 12935,
                page_seconds: { '3261cb3f1f': 9298, '29e64c6704': 120 },
                page_titles: {
                  '3261cb3f1f': 'Overview',
                  '29e64c6704': 'Pricing calculator',
                },
                last_opened_at: new Date().toISOString(),
              },
            },
          ],
        });
      }
      return Promise.resolve({});
    });

    renderShare(
      <ShareDialog projectId="p1" projectName="Brand tracker" onClose={() => undefined} />
    );
    expect(await screen.findByLabelText('Link usage')).toHaveTextContent(/3 h 35 m on pages/);
    expect(screen.getByLabelText('Link usage').textContent || '').not.toMatch(/s \/ .*min/);
    expect(screen.getByText('Overview')).toBeInTheDocument();
    expect(screen.getByText('Pricing calculator')).toBeInTheDocument();
    expect(screen.queryByText(/Page 3261/i)).not.toBeInTheDocument();
    expect(screen.getByText('2 h 34 m')).toBeInTheDocument();
  });

  it('keeps Done outside the scroll body so the action stays pinned', async () => {
    const { flowJson } = jest.requireMock('@/lib/flow-api') as {
      flowJson: jest.Mock;
    };
    flowJson.mockImplementation((path: string) => {
      if (path === '/api/me') {
        return Promise.resolve({ active_organization: { id: 'org-1' } });
      }
      if (path.includes('/members') && path.includes('/projects/')) {
        return Promise.resolve({ members: [] });
      }
      if (path.includes('/organizations/')) {
        return Promise.resolve({ members: [], invitations: [] });
      }
      if (path.includes('/shares')) {
        return Promise.resolve({
          shares: [
            {
              id: 'share-1',
              token: 'tok-abc',
              kind: 'project_link',
              password_required: false,
            },
          ],
        });
      }
      return Promise.resolve({});
    });

    renderShare(
      <ShareDialog projectId="p1" projectName="Brand tracker" onClose={() => undefined} />
    );
    const settings = await screen.findByText('Published link settings');
    expect(screen.getByRole('button', { name: 'Done' })).toBeInTheDocument();
    const dialog = document.body.querySelector('.share-dialog');
    const scroll = document.body.querySelector('.share-scroll');
    const foot = document.body.querySelector('.share-foot');
    expect(dialog?.classList.contains('flow-modal')).toBe(true);
    expect(scroll).toBeTruthy();
    expect(foot).toBeTruthy();
    expect(scroll?.contains(foot)).toBe(false);
    expect(scroll?.contains(settings)).toBe(true);
    // DialogContent centering classes must remain (TEN-268 regression: inset:0 overlay).
    expect(dialog?.className).toMatch(/left-\[50%\]/);
    expect(dialog?.className).toMatch(/top-\[50%\]/);
    expect(dialog?.className).toMatch(/translate-x-\[-50%\]/);
    expect(dialog?.className).toMatch(/translate-y-\[-50%\]/);
  });

  it.each([
    ['viewer', 'asker', 'Can ask'],
    ['editor', 'asker', 'Can ask'],
    ['asker', 'viewer', 'Can view'],
  ])('changes an existing %s to %s from the people list', async (from, to, label) => {
    const { flowJson } = jest.requireMock('@/lib/flow-api') as { flowJson: jest.Mock };
    const calls: { path: string; init?: RequestInit }[] = [];
    flowJson.mockImplementation((path: string, init?: RequestInit) => {
      calls.push({ path, init });
      if (path === '/api/me') return Promise.resolve({ active_organization: { id: 'org-1' } });
      if (path.includes('/members') && path.includes('/projects/')) {
        return Promise.resolve({
          members: [
            { user_id: 'owner-1', role: 'owner' },
            { user_id: 'guest-1', role: from },
          ],
        });
      }
      if (path.includes('/organizations/') && path.includes('/members')) {
        return Promise.resolve({
          members: [
            { user_id: 'owner-1', email: 'owner@example.com', display_name: 'Owner' },
            { user_id: 'guest-1', email: 'guest@example.com', display_name: 'Guest' },
          ],
        });
      }
      if (path.includes('/organizations/')) return Promise.resolve({ invitations: [] });
      if (path.includes('/shares')) return Promise.resolve({ shares: [] });
      return Promise.resolve({});
    });
    renderShare(
      <ShareDialog projectId="p1" projectName="Brand tracker" onClose={() => undefined} />
    );
    // The owner's role is fixed; everyone else has a role picker.
    expect(await screen.findByRole('combobox', { name: 'Role for Guest' })).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Role for Owner' })).toBeNull();
    fireEvent.click(screen.getByRole('combobox', { name: 'Role for Guest' }));
    fireEvent.click(await screen.findByRole('option', { name: label, hidden: true }));
    await waitFor(() => {
      const change = calls.find(
        call => call.path === '/api/projects/p1/members' && call.init?.method === 'POST'
      );
      expect(change).toBeTruthy();
      expect(JSON.parse(String(change?.init?.body))).toEqual({ user_id: 'guest-1', role: to });
    });
  });

  it('puts the old role back and says why when the change is refused', async () => {
    const { flowJson } = jest.requireMock('@/lib/flow-api') as { flowJson: jest.Mock };
    flowJson.mockImplementation((path: string, init?: RequestInit) => {
      if (path === '/api/me') return Promise.resolve({ active_organization: { id: 'org-1' } });
      if (path === '/api/projects/p1/members' && init?.method === 'POST') {
        return Promise.reject(new Error('Only the owner can change roles.'));
      }
      if (path.includes('/members') && path.includes('/projects/')) {
        return Promise.resolve({ members: [{ user_id: 'guest-1', role: 'viewer' }] });
      }
      if (path.includes('/organizations/') && path.includes('/members')) {
        return Promise.resolve({
          members: [{ user_id: 'guest-1', email: 'guest@example.com', display_name: 'Guest' }],
        });
      }
      if (path.includes('/organizations/')) return Promise.resolve({ invitations: [] });
      if (path.includes('/shares')) return Promise.resolve({ shares: [] });
      return Promise.resolve({});
    });
    renderShare(
      <ShareDialog projectId="p1" projectName="Brand tracker" onClose={() => undefined} />
    );
    fireEvent.click(await screen.findByRole('combobox', { name: 'Role for Guest' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Can ask', hidden: true }));
    expect(await screen.findByText('Only the owner can change roles.')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Role for Guest' })).toHaveTextContent('Can view');
  });

  it('does not show People with access · 0 while the list is still loading', async () => {
    const { flowJson } = jest.requireMock('@/lib/flow-api') as {
      flowJson: jest.Mock;
    };
    let releaseMembers: (value: { members: { user_id: string; role: string }[] }) => void = () =>
      undefined;
    const members = new Promise<{ members: { user_id: string; role: string }[] }>(resolve => {
      releaseMembers = resolve;
    });
    flowJson.mockImplementation((path: string) => {
      if (path === '/api/me') {
        return Promise.resolve({ active_organization: { id: 'org-1', name: 'Acme' } });
      }
      if (path.includes('/members') && path.includes('/projects/')) {
        return members;
      }
      if (path.includes('/organizations/')) {
        return Promise.resolve({ members: [], invitations: [] });
      }
      if (path.includes('/shares')) {
        return Promise.resolve({ shares: [] });
      }
      return Promise.resolve({});
    });

    renderShare(
      <ShareDialog projectId="p1" projectName="Brand tracker" onClose={() => undefined} />
    );
    expect(await screen.findByText('Share Brand tracker')).toBeInTheDocument();
    expect(screen.getByText('People with access')).toBeInTheDocument();
    expect(screen.getByText('Loading people')).toBeInTheDocument();
    expect(screen.queryByText(/People with access ·/)).toBeNull();

    releaseMembers({ members: [{ user_id: 'owner-1', role: 'owner' }] });
    expect(await screen.findByText(/People with access · 1/)).toBeInTheDocument();
  });

  it('keeps Invite off until an email is entered', async () => {
    renderShare(
      <ShareDialog projectId="p1" projectName="Brand tracker" onClose={() => undefined} />
    );
    const invite = await screen.findByRole('button', { name: 'Invite' });
    expect(invite).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: '   ' } });
    expect(invite).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'asker@example.com' } });
    expect(invite).toBeEnabled();
  });
});
