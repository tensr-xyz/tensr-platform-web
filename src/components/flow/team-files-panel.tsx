'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { getStytchBearerForTensrApi } from '@/utils/auth';
import { listTeamFiles, useTeamFile, type TeamFileRow } from '@/lib/data-sources';
import './team-files-panel.css';

/** Sources → Team files: org uploads reusable in any project (TEN-160 C7). */
export function TeamFilesPanel({ projectId, onUsed }: { projectId: string; onUsed: () => void }) {
  const [files, setFiles] = useState<TeamFileRow[]>([]);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const token = getStytchBearerForTensrApi();
    if (!token) {
      setLoaded(true);
      return;
    }
    let cancelled = false;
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
  }, [projectId]);

  if (!loaded) {
    return (
      <div className="sources-block team-files-panel">
        <div className="sources-block-head">
          <h2>Team files</h2>
          <p className="flow-muted">Loading…</p>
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
      {files.length === 0 ? (
        <p className="flow-muted sources-none">
          None yet. Upload a file with the organisation workspace open, then mark it as a Team file
          from the file menu — or ask a teammate to share one.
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
