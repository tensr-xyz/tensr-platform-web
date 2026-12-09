'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { getStytchBearerForTensrApi } from '@/utils/auth';
import {
  fetchSavedConnectorCredentials,
  removeConnectorCredentials,
  type SavedConnectorCredential,
} from '@/lib/survey-connectors';
import './saved-connector-logins.css';

/** Sources → saved survey logins (TEN-159 C6). Secrets are never shown. */
export function SavedConnectorLogins({
  refreshKey = 0,
  onChanged,
}: {
  refreshKey?: number;
  onChanged?: () => void;
}) {
  const [rows, setRows] = useState<SavedConnectorCredential[]>([]);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const token = getStytchBearerForTensrApi();
    if (!token) {
      setRows([]);
      return;
    }
    try {
      const next = await fetchSavedConnectorCredentials(token);
      setRows(next);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Saved logins could not be loaded.');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  const remove = async (platform: string) => {
    const token = getStytchBearerForTensrApi();
    if (!token) {
      setError('Sign in again to remove a login.');
      return;
    }
    setBusy(platform);
    setError('');
    try {
      await removeConnectorCredentials(token, platform);
      await load();
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The login was not removed.');
    } finally {
      setBusy('');
    }
  };

  if (!rows.length && !error) return null;

  return (
    <div className="saved-connector-logins" aria-label="Saved survey logins">
      <strong className="saved-connector-logins-title">Saved survey logins</strong>
      <p className="flow-muted saved-connector-logins-note">
        Stored encrypted for this workspace. Tensr never shows the token again.
      </p>
      <div className="saved-connector-logins-list">
        {rows.map(row => (
          <div key={row.platform} className="saved-connector-login-row">
            <span className="saved-connector-login-label">{row.label || row.platform}</span>
            <Button
              type="button"
              className="flow-btn"
              disabled={busy === row.platform}
              onClick={() => void remove(row.platform)}
            >
              {busy === row.platform ? 'Removing…' : 'Remove'}
            </Button>
          </div>
        ))}
      </div>
      {error ? <p className="flow-error">{error}</p> : null}
    </div>
  );
}
