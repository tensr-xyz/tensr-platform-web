'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { getStytchBearerForTensrApi } from '@/utils/auth';
import {
  FALLBACK_CONNECTORS,
  fetchSavedConnectorCredentials,
  missingConnectorFields,
  refreshConnectorDataset,
  removeConnectorCredentials,
  type PlatformPullResult,
  type SurveyConnector,
} from '@/lib/survey-connectors';

/** The fields a re-pull asks for again: the logins. Server and region are remembered with the file. */
export function refreshFields(connector: SurveyConnector | undefined): SurveyConnector {
  const base = connector || FALLBACK_CONNECTORS[0];
  return { ...base, fields: (base.fields || []).filter(field => field.secret) };
}

export function RefreshSurveyDialog({
  open,
  onOpenChange,
  datasetId,
  platformId,
  surveyLabel,
  catalog = FALLBACK_CONNECTORS,
  onRefreshed,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  datasetId: string;
  platformId: string;
  surveyLabel: string;
  catalog?: SurveyConnector[];
  onRefreshed: (result: PlatformPullResult) => void | Promise<void>;
}) {
  const connector = refreshFields(catalog.find(row => row.id === platformId));
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [hasSaved, setHasSaved] = useState(false);

  useEffect(() => {
    if (!open) return;
    const token = getStytchBearerForTensrApi();
    if (!token) return;
    let cancelled = false;
    void fetchSavedConnectorCredentials(token)
      .then(rows => {
        if (!cancelled) setHasSaved(rows.some(row => row.platform === platformId));
      })
      .catch(() => {
        if (!cancelled) setHasSaved(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, platformId]);

  const close = (next: boolean) => {
    onOpenChange(next);
    if (!next) {
      setValues({});
      setError('');
      setBusy(false);
    }
  };

  const refresh = async () => {
    const token = getStytchBearerForTensrApi();
    if (!token) {
      setError('Sign in again to refresh this file.');
      return;
    }
    if (!hasSaved) {
      const missing = missingConnectorFields(connector, values);
      if (missing.length) {
        setError(
          `Enter the ${missing.map(field => field.label.toLowerCase()).join(' and ')} first.`
        );
        return;
      }
    }
    setBusy(true);
    setError('');
    try {
      const result = await refreshConnectorDataset(token, datasetId, values);
      await onRefreshed(result);
      close(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The refresh did not finish.');
    } finally {
      setBusy(false);
    }
  };

  const removeSaved = async () => {
    const token = getStytchBearerForTensrApi();
    if (!token) {
      setError('Sign in again to remove a login.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await removeConnectorCredentials(token, platformId);
      setHasSaved(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The login was not removed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sources-connect-dialog">
        <DialogHeader>
          <DialogTitle>Refresh {surveyLabel}</DialogTitle>
          <DialogDescription>
            Pulls the latest responses into a new version. Your tables, coding and weights stay with
            the same respondents.
            {hasSaved
              ? ' Using the encrypted login saved for this workspace.'
              : ' Enter the login, or save one from Add data first.'}
          </DialogDescription>
        </DialogHeader>
        <div className="sources-connect-fields">
          {hasSaved ? (
            <div className="sources-surveys" aria-label="Saved login">
              <strong>Login saved for this workspace</strong>
              <span className="flow-muted">Tensr never shows the token again.</span>
              <div className="flow-row sources-connect-actions">
                <Button
                  className="flow-btn"
                  type="button"
                  disabled={busy}
                  onClick={() => void removeSaved()}
                >
                  Remove
                </Button>
              </div>
            </div>
          ) : (
            (connector.fields || []).map(field => (
              <label key={field.key} className="new-project-field">
                <span>{field.label}</span>
                <Input
                  type="password"
                  value={values[field.key] || ''}
                  onChange={event => {
                    const next = event.target.value;
                    setValues(current => ({ ...current, [field.key]: next }));
                  }}
                  aria-label={`${connector.label} ${field.label}`}
                  placeholder={field.placeholder}
                  autoComplete="off"
                />
              </label>
            ))
          )}
          <div className="flow-row sources-connect-actions">
            <Button className="flow-btn" type="button" onClick={() => close(false)}>
              Cancel
            </Button>
            <Button
              className="flow-btn primary"
              type="button"
              disabled={busy}
              onClick={() => void refresh()}
            >
              {busy ? 'Refreshing…' : 'Refresh'}
            </Button>
          </div>
          {error ? <p className="flow-error">{error}</p> : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
