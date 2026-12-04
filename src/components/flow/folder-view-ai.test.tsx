import { render, screen, waitFor } from '@testing-library/react';
import { FolderView } from './folder-view';

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

jest.mock('@/hooks/api/use-auth', () => ({
  useAuth: () => ({ user: { userId: 'u1' } }),
}));

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(),
}));

const flowJson = () => (jest.requireMock('@/lib/flow-api') as { flowJson: jest.Mock }).flowJson;

function setup(opts: { role: string; name: string; aiEnabled?: boolean }) {
  flowJson().mockReset();
  flowJson().mockImplementation((path: string, init?: { method?: string; body?: string }) => {
    if (path === '/api/me') return Promise.resolve({ active_organization: { role: opts.role } });
    if (init?.method === 'PATCH') {
      return Promise.resolve({ folder: { ai_enabled: JSON.parse(init.body || '{}').ai_enabled } });
    }
    return Promise.resolve({});
  });
  const onChanged = jest.fn().mockResolvedValue(undefined);
  render(
    <FolderView
      folder={{ id: 'f1', name: opts.name, ai_enabled: opts.aiEnabled }}
      projects={[]}
      members={{}}
      datasets={[]}
      onNewProject={jest.fn()}
      onChanged={onChanged}
    />
  );
  return { onChanged };
}

describe('folder view AI switch (TEN-174)', () => {
  it.each(['Octavia Energy', 'Halden Bank', 'Internal'])(
    'shows the off banner for %s only while AI is off',
    name => {
      setup({ role: 'member', name, aiEnabled: false });
      expect(screen.getByText('AI is off for this folder')).toBeTruthy();
    }
  );

  it('shows no banner while AI is on or unset', () => {
    setup({ role: 'member', name: 'Octavia Energy' });
    expect(screen.queryByText('AI is off for this folder')).toBeNull();
  });

  it.each(['member', 'viewer'])('hides the folder menu from a %s', async role => {
    setup({ role, name: 'Octavia Energy' });
    await waitFor(() => expect(flowJson()).toHaveBeenCalledWith('/api/me'));
    expect(screen.queryByLabelText('Folder options')).toBeNull();
  });

  it('lets an owner see the menu', async () => {
    setup({ role: 'owner', name: 'Octavia Energy' });
    expect(await screen.findByLabelText('Folder options')).toBeTruthy();
  });
});
