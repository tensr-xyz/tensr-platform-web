'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { getStytchBearerForTensrApi } from '@/utils/auth';
import { PERSONAL_ACCOUNT_KEY } from '@/lib/active-organisation';
import { listTeamFiles, useTeamFile, type TeamFileRow } from '@/lib/data-sources';
import './team-files-panel.css';
import { Loader } from '@/components/molecules/loading';

function organisationWorkspaceOpen(): boolean {
  if (typeof window === 'undefined') return false;
  const orgId = localStorage.getItem('activeOrganizationId');
  return Boolean(orgId && orgId !== PERSONAL_ACCOUNT_KEY);
}

/** Sources → Team files: org uploads reusable in any project (TEN-160 C7). */
export function TeamFilesPanel({
  projectId,
  onUsed,
  reloadToken = 0,
}: {
  projectId: string;
  onUsed: () => void;
  /** Bump after Mark as a Team file so the list reloads. */
  reloadToken?: number;
}) {
  const [files, setFiles] = useState<TeamFileRow[]>([]);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');
  const [loaded, setLoaded] = useState(false);
  const orgOpen = organisationWorkspaceOpen();

  useEffect(() => {
    const token = getStytchBearerForTensrApi();
    if (!token || !orgOpen) {
      setFiles([]);
      setLoaded(true);
      return;
    }
    let cancelled = false;
    setLoaded(false);
    void listTeamFiles(token)
      .then(rows => {
        if (!cancelled) setFiles(rows);
      })
      .catch(err => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load Team files.');
      })
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [projectId, reloadToken, orgOpen]);

  if (!loaded) {
    return (
      <div className="sources-block team-files-panel">
        <div className="sources-block-head">
          <h2>Team files</h2>
          <Loader centered size="sm" />
        </div>
      </div>
    );
  }

  return (
    <div className="sources-block team-files-panel">
      <div className="sources-block-head">
        <h2>Team files</h2>
        <p className="flow-muted">
          Uploads shared across this organisation. Use one here without uploading it again.
        </p>
      </div>
      {!orgOpen ? (
        <p className="flow-muted sources-none">
          Team files need an organisation workspace. Switch to a team, then open a file&apos;s ···
          menu and choose Mark as a Team file.
        </p>
      ) : files.length === 0 ? (
        <p className="flow-muted sources-none">
          None yet. Open any file&apos;s ··· menu and choose Mark as a Team file — or upload with
          this organisation workspace open.
        </p>
      ) : (
        <ul className="team-files-list">
          {files.map(file => {
            const already = (file.shared_in_projects || []).includes(projectId);
            return (
              <li key={file.dataset_id} className="team-files-row">
                <span className="team-files-name" title={file.original_filename}>
                  {file.original_filename}
                  {file.n_rows != null ? (
                    <span className="flow-muted">
                      {' '}
                      · {Number(file.n_rows).toLocaleString('en-GB')} rows
                    </span>
                  ) : null}
                </span>
                <Button
                  type="button"
                  className="flow-btn"
                  disabled={already || busyId === file.dataset_id}
                  onClick={() => {
                    const token = getStytchBearerForTensrApi();
                    if (!token) {
                      setError('Sign in again.');
                      return;
                    }
                    setBusyId(file.dataset_id);
                    setError('');
                    void useTeamFile(token, file.dataset_id, projectId)
                      .then(() => onUsed())
                      .catch(err =>
                        setError(err instanceof Error ? err.message : 'Could not use that file.')
                      )
                      .finally(() => setBusyId(''));
                  }}
                >
                  {already
                    ? 'In this project'
                    : busyId === file.dataset_id
                      ? 'Adding…'
                      : 'Use here'}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      {error ? <p className="flow-error">{error}</p> : null}
    </div>
  );
}
