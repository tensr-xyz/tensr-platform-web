import { tensrApiUrl } from '@/lib/tensr-api-url';

/** Workspace / project AI switch (TEN-174). Missing means on. */
export function isAiEnabled(flag: unknown): boolean {
  if (flag === false || flag === 0 || flag === '0' || flag === 'false' || flag === 'off') {
    return false;
  }
  return true;
}

export function aiDisabledMessage(
  scope: 'organization' | 'folder' | 'project' = 'organization'
): string {
  if (scope === 'project') return 'AI is turned off for this project.';
  if (scope === 'folder') return 'AI is turned off for this folder.';
  return 'AI is turned off for this workspace.';
}

export async function updateOrganizationAiEnabled(
  organizationId: string,
  aiEnabled: boolean,
  token: string
): Promise<{ ai_enabled: boolean }> {
  const res = await fetch(tensrApiUrl(`/api/organizations/${organizationId}`), {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ ai_enabled: aiEnabled }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(text || `Could not update AI setting (${res.status})`);
  }
  const page = (await res.json()) as { organization?: { ai_enabled?: boolean } };
  return { ai_enabled: isAiEnabled(page.organization?.ai_enabled ?? aiEnabled) };
}

export async function updateProjectAiEnabled(
  projectId: string,
  aiEnabled: boolean,
  token: string
): Promise<{ ai_enabled: boolean }> {
  const res = await fetch(tensrApiUrl(`/api/projects/${projectId}`), {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ ai_enabled: aiEnabled }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(text || `Could not update project AI setting (${res.status})`);
  }
  const page = (await res.json()) as { project?: { ai_enabled?: boolean } };
  return { ai_enabled: isAiEnabled(page.project?.ai_enabled ?? aiEnabled) };
}

/** Turn AI off (or on) for every project in a folder. Workspace owners only. */
export async function updateFolderAiEnabled(
  folderId: string,
  aiEnabled: boolean,
  token: string
): Promise<{ ai_enabled: boolean }> {
  const res = await fetch(tensrApiUrl(`/api/project-folders/${folderId}`), {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ ai_enabled: aiEnabled }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(text || `Could not update folder AI setting (${res.status})`);
  }
  const page = (await res.json()) as { folder?: { ai_enabled?: boolean } };
  return { ai_enabled: isAiEnabled(page.folder?.ai_enabled ?? aiEnabled) };
}

/** Words on the folder's "···" menu and the banner shown while a folder has AI off (Paper TEN-174 · Folder view). */
export function folderAiCopy(folderName: string) {
  const name = folderName.trim() || 'this folder';
  return {
    menuTitle: 'AI in this folder',
    menuDetail: `Off turns Chat, Explain this and commentary off for every project in ${name}. Workspace owners only.`,
    menuNote:
      "Every project here follows this switch. Switching it on again restores each project's own AI settings.",
    bannerTitle: 'AI is off for this folder',
    bannerDetail:
      'Chat, Explain this and commentary are off in every project here. Owners switch it back on from ···.',
  };
}
