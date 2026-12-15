'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { getStytchBearerForTensrApi } from '@/utils/auth';
import { PERSONAL_ACCOUNT_KEY } from '@/lib/active-organisation';
import { OtherPlacesPanel } from '@/components/flow/other-places-panel';
import { OTHER_PLACES, type OtherPlaceId } from '@/lib/data-import';
import { EXPORT_GUIDES, EXPORT_GUIDE_FOOTER, exportGuideFor } from '@/lib/export-guides';
import {
  fetchSavedConnectorCredentials,
  fetchSurveyConnectors,
  listPlatformSurveys,
  missingConnectorFields,
  pullableConnectors,
  pullPlatformSurvey,
  removeConnectorCredentials,
  requestSurveyConnector,
  saveConnectorCredentials,
  surveyStatusNote,
  type PlatformPullResult,
  type PlatformSurvey,
  type SavedConnectorCredential,
  type SurveyConnector,
} from '@/lib/survey-connectors';
import {
  ACCEPTED_UPLOAD_SHORT_LABEL,
  IMPORT_UPLOAD_SHORT_LABEL,
} from '@/lib/accepted-upload-types';
import './connect-survey-dialog.css';

export type ConnectMode = 'platform' | 'request';

export function ConnectSurveyDialog({
  open,
  onOpenChange,
  onPulled,
  title = 'Add data',
  initialMode = 'platform',
  initialPlatform = '',
  onChooseFile,
  footerSlot,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPulled: (result: PlatformPullResult) => void | Promise<void>;
  title?: string;
  initialMode?: ConnectMode;
  /** Empty until the person picks a platform — credential fields stay closed (TEN-158 C6). */
  initialPlatform?: string;
  /** Opens the file picker on the screen behind the dialog (the export steps end with a file). */
  onChooseFile?: () => void;
  /** Extra actions under the dialog (e.g. Paste SPSS syntax from project Import). */
  footerSlot?: ReactNode;
}) {
  const isImport = title.trim().toLowerCase() === 'import';
  const [mode, setMode] = useState<ConnectMode>(initialMode);
  const [place, setPlace] = useState<OtherPlaceId | null>(null);
  const [guideId, setGuideId] = useState('');
  const [catalog, setCatalog] = useState<SurveyConnector[]>(() => pullableConnectors(null));
  const [platformId, setPlatformId] = useState(initialPlatform);
  const [values, setValues] = useState<Record<string, string>>({});
  const [surveys, setSurveys] = useState<PlatformSurvey[]>([]);
  const [listedFor, setListedFor] = useState('');
  const [surveyId, setSurveyId] = useState('');
  const [requestPlatform, setRequestPlatform] = useState('');
  const [requestNote, setRequestNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [saveLogin, setSaveLogin] = useState(true);
  const [savedLogins, setSavedLogins] = useState<SavedConnectorCredential[]>([]);

  useEffect(() => {
    if (!open) return;
    const token = getStytchBearerForTensrApi();
    if (!token) return;
    let cancelled = false;
    void fetchSurveyConnectors(token)
      .then(rows => {
        if (!cancelled) setCatalog(pullableConnectors(rows));
      })
      .catch(() => {
        // The built-in list already shows every platform.
      });
    void fetchSavedConnectorCredentials(token)
      .then(rows => {
        if (!cancelled) setSavedLogins(rows);
      })
      .catch(() => {
        if (!cancelled) setSavedLogins([]);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const platform = catalog.find(row => row.id === platformId);
  const fields = platform?.fields || [];
  const savedForPlatform = savedLogins.find(row => row.platform === platform?.id);
  const platformChosen = Boolean(platform);

  const reset = () => {
    setMode(initialMode);
    setPlace(null);
    setGuideId('');
    setPlatformId(initialPlatform);
    setValues({});
    setSurveys([]);
    setListedFor('');
    setSurveyId('');
    setRequestPlatform('');
    setRequestNote('');
    setBusy(false);
    setMessage('');
    setError('');
    setSaveLogin(true);
  };

  const choosePlatform = (id: string) => {
    setPlace(null);
    setGuideId('');
    if (id === platformId) return;
    setPlatformId(id);
    setValues({});
    setSurveys([]);
    setListedFor('');
    setSurveyId('');
    setError('');
    setMessage('');
  };

  const credentialsReady = () => {
    if (!platform) return false;
    if (savedForPlatform) return true;
    const missing = missingConnectorFields(platform, values);
    if (missing.length) {
      setError(`Enter the ${missing.map(field => field.label.toLowerCase()).join(' and ')} first.`);
      return false;
    }
    return true;
  };

  const maybeSaveLogin = async (token: string) => {
    if (!platform || !saveLogin || savedForPlatform) return;
    const missing = missingConnectorFields(platform, values);
    if (missing.length) return;
    const saved = await saveConnectorCredentials(token, platform.id, values);
    setSavedLogins(current => {
      const without = current.filter(row => row.platform !== saved.platform);
      return [...without, saved];
    });
  };

  const loadSurveys = async () => {
    if (!platform) return;
    const token = getStytchBearerForTensrApi();
    if (!token) {
      setError(`Sign in again to connect ${platform.label}.`);
      return;
    }
    if (!credentialsReady()) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await maybeSaveLogin(token);
      const rows = await listPlatformSurveys(token, platform.id, values);
      setSurveys(rows);
      setListedFor(platform.id);
      setSurveyId(rows[0]?.id || '');
      if (!rows.length) setError(`${platform.label} has no surveys this login can read.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : `${platform.label} could not list surveys.`);
    } finally {
      setBusy(false);
    }
  };

  const pull = async () => {
    if (!platform) return;
    const token = getStytchBearerForTensrApi();
    if (!token) {
      setError(`Sign in again to connect ${platform.label}.`);
      return;
    }
    if (!surveyId) {
      setError('Pick a survey to import.');
      return;
    }
    if (!credentialsReady()) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await maybeSaveLogin(token);
      const match = surveys.find(row => row.id === surveyId);
      const orgId =
        typeof window !== 'undefined' ? localStorage.getItem('activeOrganizationId') : null;
      const scope = orgId && orgId !== PERSONAL_ACCOUNT_KEY ? 'team' : 'personal';
      const result = await pullPlatformSurvey(token, {
        platform: platform.id,
        credentials: values,
        surveyId,
        surveyName: match?.name,
        scope,
      });
      await onPulled(result);
      onOpenChange(false);
      reset();
    } catch (err) {
      setError(err instanceof Error ? err.message : `${platform.label} import failed.`);
    } finally {
      setBusy(false);
    }
  };

  const removeSavedLogin = async () => {
    if (!platform || !savedForPlatform) return;
    const token = getStytchBearerForTensrApi();
    if (!token) {
      setError('Sign in again to remove a login.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await removeConnectorCredentials(token, platform.id);
      setSavedLogins(current => current.filter(row => row.platform !== platform.id));
      setMessage('Saved login removed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The login was not removed.');
    } finally {
      setBusy(false);
    }
  };

  const submitRequest = async () => {
    const token = getStytchBearerForTensrApi();
    if (!token) {
      setError('Sign in again to send a request.');
      return;
    }
    if (!requestPlatform.trim()) {
      setError('Say which survey platform you need.');
      return;
    }
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const out = await requestSurveyConnector(token, requestPlatform.trim(), requestNote.trim());
      setMessage(out.message || 'Request sent.');
      setRequestPlatform('');
      setRequestNote('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The request did not send.');
    } finally {
      setBusy(false);
    }
  };

  const guide = exportGuideFor(guideId);
  const showSurveys = listedFor === platform?.id && surveys.length > 0;

  return (
    <Dialog
      open={open}
      onOpenChange={next => {
        onOpenChange(next);
        if (!next) reset();
      }}
    >
      <DialogContent
        className="sources-connect-dialog"
        onPointerDownOutside={event => {
          // TEN-160 C3: while Paste/Other places is open, outside clicks must not
          // dismiss without a create (Drop a file closes with no POST).
          if (place) event.preventDefault();
        }}
        onInteractOutside={event => {
          if (place) event.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle>{mode === 'platform' ? title : 'Ask for another connector'}</DialogTitle>
          <DialogDescription>
            {mode === 'platform'
              ? isImport
                ? 'One place for every format: data files, setup scripts, Triple-S, Dimensions, and Q packages.'
                : 'Labels, codes and question structure come across intact. You can save the login encrypted for this workspace.'
              : 'Tell us which survey platform to add next. We email hello@tensr.xyz and use these to decide the order.'}
          </DialogDescription>
        </DialogHeader>

        {mode === 'platform' && onChooseFile && !place ? (
          <Button
            type="button"
            className="sources-connect-drop"
            data-testid="import-drop-zone"
            onClick={() => {
              onOpenChange(false);
              reset();
              onChooseFile();
            }}
          >
            <strong>Drop a file or browse</strong>
            <span>{isImport ? IMPORT_UPLOAD_SHORT_LABEL : ACCEPTED_UPLOAD_SHORT_LABEL}</span>
          </Button>
        ) : null}

        <div className="sources-connect-tabs">
          <Button
            type="button"
            className="flow-btn"
            data-active={mode === 'platform'}
            onClick={() => {
              setMode('platform');
              setError('');
              setMessage('');
            }}
          >
            Survey platforms
          </Button>
          <Button
            type="button"
            className="flow-btn"
            data-active={mode === 'request'}
            onClick={() => {
              setMode('request');
              setError('');
              setMessage('');
            }}
          >
            Ask for another
          </Button>
        </div>

        {mode === 'platform' ? (
          <div className="sources-connect-fields">
            <div className="sources-platforms" role="group" aria-label="Survey platforms">
              {catalog.map(row => (
                <Button
                  key={row.id}
                  type="button"
                  className="sources-platform"
                  data-active={!place && !guideId && row.id === platform?.id}
                  aria-pressed={!place && !guideId && row.id === platform?.id}
                  onClick={() => choosePlatform(row.id)}
                >
                  <strong>{row.label}</strong>
                  <span>
                    {listedFor === row.id && surveys.length
                      ? `Connected · ${surveys.length} ${surveys.length === 1 ? 'survey' : 'surveys'}`
                      : 'Connect'}
                  </span>
                </Button>
              ))}
            </div>

            <strong className="sources-group-label">Other places</strong>
            <div className="sources-platforms" role="group" aria-label="Other places">
              {OTHER_PLACES.map(row => (
                <Button
                  key={row.id}
                  type="button"
                  className="sources-platform"
                  data-active={place === row.id}
                  aria-pressed={place === row.id}
                  disabled={!row.available}
                  onClick={() => {
                    if (!row.available) return;
                    setGuideId('');
                    setPlace(row.id);
                    setError('');
                    setMessage('');
                  }}
                >
                  <strong>{row.label}</strong>
                  {row.available ? null : <span>Coming soon</span>}
                </Button>
              ))}
            </div>

            {EXPORT_GUIDES.length ? (
              <>
                <strong className="sources-group-label">Export a file from another tool</strong>
                <div
                  className="sources-platforms"
                  role="group"
                  aria-label="Export a file from another tool"
                >
                  {EXPORT_GUIDES.map(row => (
                    <Button
                      key={row.id}
                      type="button"
                      className="sources-platform"
                      data-active={guideId === row.id}
                      aria-pressed={guideId === row.id}
                      onClick={() => {
                        setPlace(null);
                        setGuideId(row.id);
                        setError('');
                        setMessage('');
                      }}
                    >
                      <strong>{row.label}</strong>
                    </Button>
                  ))}
                </div>
              </>
            ) : null}

            {guide ? (
              <div className="sources-surveys" aria-label={`${guide.label} export steps`}>
                <strong>{guide.label} · get a file Tensr can read</strong>
                <ol className="sources-export-steps">
                  {guide.steps.map(step => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
                <span className="flow-muted">{EXPORT_GUIDE_FOOTER}</span>
                <div className="flow-row sources-connect-actions">
                  <Button
                    className="flow-btn"
                    type="button"
                    onClick={() => {
                      setRequestPlatform(guide.label);
                      setMode('request');
                      setGuideId('');
                      setError('');
                      setMessage('');
                    }}
                  >
                    Request a connector
                  </Button>
                  {onChooseFile ? (
                    <Button
                      className="flow-btn primary"
                      type="button"
                      onClick={() => {
                        onOpenChange(false);
                        reset();
                        onChooseFile();
                      }}
                    >
                      Choose a file
                    </Button>
                  ) : null}
                </div>
              </div>
            ) : null}

            {place ? (
              <OtherPlacesPanel
                key={place}
                place={place}
                onCancel={() => setPlace(null)}
                onImported={async result => {
                  await onPulled(result);
                  onOpenChange(false);
                  reset();
                }}
              />
            ) : guide || !platformChosen ? null : (
              <>
                {savedForPlatform ? (
                  <div className="sources-surveys" aria-label="Saved login">
                    <strong>Login saved for this workspace</strong>
                    <span className="flow-muted">
                      Tensr never shows the token again. List surveys uses the saved login.
                    </span>
                    <div className="flow-row sources-connect-actions">
                      <Button
                        className="flow-btn"
                        type="button"
                        disabled={busy}
                        onClick={() => void removeSavedLogin()}
                      >
                        Remove
                      </Button>
                    </div>
                  </div>
                ) : (
                  <>
                    {fields.map(field => (
                      <label key={field.key} className="new-project-field">
                        <span>{field.label}</span>
                        <Input
                          type={field.secret ? 'password' : 'text'}
                          value={values[field.key] || ''}
                          onChange={event => {
                            const next = event.target.value;
                            setValues(current => ({ ...current, [field.key]: next }));
                          }}
                          aria-label={`${platform?.label} ${field.label}`}
                          placeholder={field.placeholder}
                          autoComplete="off"
                        />
                      </label>
                    ))}
                    <label className="new-project-field sources-save-login">
                      <Checkbox
                        checked={saveLogin}
                        onCheckedChange={checked => setSaveLogin(checked === true)}
                        aria-label="Save login for this workspace"
                      />
                      <span>Save login for this workspace (encrypted)</span>
                    </label>
                  </>
                )}

                {showSurveys ? (
                  <div
                    className="sources-surveys"
                    role="radiogroup"
                    aria-label={`${platform?.label} surveys`}
                  >
                    <strong>{platform?.label} · pick a survey</strong>
                    {surveys.map(row => {
                      const note = surveyStatusNote(row);
                      return (
                        <Button
                          key={row.id}
                          type="button"
                          role="radio"
                          aria-checked={row.id === surveyId}
                          className="sources-survey"
                          data-active={row.id === surveyId}
                          onClick={() => setSurveyId(row.id)}
                        >
                          <span>{row.name}</span>
                          {note ? <span className="flow-muted">{note}</span> : null}
                        </Button>
                      );
                    })}
                  </div>
                ) : null}

                <div className="flow-row sources-connect-actions">
                  <Button className="flow-btn" type="button" onClick={() => onOpenChange(false)}>
                    Cancel
                  </Button>
                  {showSurveys ? (
                    <Button
                      className="flow-btn primary"
                      type="button"
                      disabled={busy || !surveyId}
                      onClick={() => void pull()}
                    >
                      {busy ? 'Importing…' : 'Import survey'}
                    </Button>
                  ) : (
                    <Button
                      className="flow-btn primary"
                      type="button"
                      disabled={busy}
                      onClick={() => void loadSurveys()}
                    >
                      {busy ? 'Listing…' : 'List surveys'}
                    </Button>
                  )}
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="sources-connect-fields">
            <label className="new-project-field">
              <span>Platform</span>
              <Input
                value={requestPlatform}
                onChange={event => setRequestPlatform(event.target.value)}
                aria-label="Survey platform to request"
                placeholder="Platform name"
              />
            </label>
            <label className="new-project-field">
              <span>Note (optional)</span>
              <Textarea
                value={requestNote}
                onChange={event => setRequestNote(event.target.value)}
                aria-label="Connector request note"
                placeholder="What you need from the connection"
              />
            </label>
            <div className="flow-row sources-connect-actions">
              <Button className="flow-btn" type="button" onClick={() => onOpenChange(false)}>
                Close
              </Button>
              <Button
                className="flow-btn primary"
                type="button"
                disabled={busy}
                onClick={() => void submitRequest()}
              >
                {busy ? 'Sending…' : 'Send request'}
              </Button>
            </div>
          </div>
        )}
        {message ? <p className="flow-muted">{message}</p> : null}
        {error ? <p className="flow-error">{error}</p> : null}
        {footerSlot ? <div className="sources-connect-footer-slot">{footerSlot}</div> : null}
      </DialogContent>
    </Dialog>
  );
}
