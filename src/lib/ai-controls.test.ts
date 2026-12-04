import {
  aiDisabledMessage,
  folderAiCopy,
  isAiEnabled,
  updateFolderAiEnabled,
  updateOrganizationAiEnabled,
  updateProjectAiEnabled,
} from './ai-controls';

describe('ai controls client', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('treats missing as on and falsey flags as off', () => {
    expect(isAiEnabled(undefined)).toBe(true);
    expect(isAiEnabled(true)).toBe(true);
    expect(isAiEnabled(false)).toBe(false);
    expect(isAiEnabled('off')).toBe(false);
    expect(aiDisabledMessage('organization')).toContain('workspace');
    expect(aiDisabledMessage('project')).toContain('project');
  });

  it('puts organization ai_enabled', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ organization: { id: 'org-1', ai_enabled: false } }),
    }) as unknown as typeof fetch;

    const result = await updateOrganizationAiEnabled('org-1', false, 'tok');
    expect(result.ai_enabled).toBe(false);
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/organizations/org-1'),
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({ ai_enabled: false }),
      })
    );
  });

  it('patches project ai_enabled', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ ok: true, project: { id: 'proj-1', ai_enabled: false } }),
    }) as unknown as typeof fetch;

    const result = await updateProjectAiEnabled('proj-1', false, 'tok');
    expect(result.ai_enabled).toBe(false);
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/projects/proj-1'),
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({ ai_enabled: false }),
      })
    );
  });
});

describe('folder AI switch', () => {
  const originalFetch = global.fetch;
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it.each([false, true])('patches the folder with ai_enabled %s', async enabled => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ folder: { id: 'f1', ai_enabled: enabled } }),
    }) as unknown as typeof fetch;
    const result = await updateFolderAiEnabled('f1', enabled, 'tok');
    expect(result.ai_enabled).toBe(enabled);
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/project-folders/f1'),
      expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ ai_enabled: enabled }) })
    );
  });

  it('surfaces the server message and names the folder scope', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 403,
      text: async () => 'Owner role required',
    }) as unknown as typeof fetch;
    await expect(updateFolderAiEnabled('f1', false, 'tok')).rejects.toThrow('Owner role required');
    expect(aiDisabledMessage('folder')).toContain('folder');
  });
});

describe('folder AI copy', () => {
  it.each(['Octavia Energy', 'Halden Bank', '  Internal  '])(
    'names %s in the menu detail',
    name => {
      const copy = folderAiCopy(name);
      expect(copy.menuDetail).toContain(name.trim());
      expect(copy.bannerTitle).toBe('AI is off for this folder');
    }
  );

  it('falls back to a plain phrase for a blank name and never shows ids or codes', () => {
    const copy = folderAiCopy('   ');
    expect(copy.menuDetail).toContain('this folder');
    for (const text of Object.values(copy)) expect(text).not.toMatch(/ai_enabled|folder_id|_/);
  });
});
