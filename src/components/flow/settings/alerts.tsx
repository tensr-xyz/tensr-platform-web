'use client';

import { useState } from 'react';
import { useOrganizationContext } from '@/contexts/organisation-context';
import { flowJson } from '@/lib/flow-api';
import {
  emailsFieldValue,
  isSlackWebhookUrl,
  normalizeAlertDestinations,
  parseAlertEmails,
  type AlertDestinations,
} from '@/lib/alert-destinations';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SettingsError, SkeletonCard } from './parts';
import { errorText, type MePage } from './settings-data';
import { useLoad } from './use-load';
import './alerts.css';

type AlertsPage = {
  orgId: string;
  canEdit: boolean;
  alerts: AlertDestinations;
};

async function loadAlerts(orgId: string): Promise<AlertsPage> {
  const [me, page] = await Promise.all([
    flowJson<MePage>('/api/me'),
    flowJson<{ alerts?: AlertDestinations }>(`/api/organizations/${orgId}/alerts`),
  ]);
  const canEdit =
    Boolean(me.active_organization?.id === orgId && me.active_organization?.role === 'owner') ||
    !me.active_organization;
  return {
    orgId,
    canEdit,
    alerts: normalizeAlertDestinations(page.alerts),
  };
}

/** Paper TEN-175 · Settings · Alerts (Slack webhook + email). */
export function SettingsAlerts() {
  const { activeOrganization, isPersonalAccount, userOrganizations } = useOrganizationContext();
  const personal = userOrganizations.find(org => org.isPersonal);
  const orgId =
    !isPersonalAccount && activeOrganization ? activeOrganization.id : personal?.id || '';

  const { state, retry, setData } = useLoad(async () => {
    if (!orgId) throw new Error('Open a workspace to set alert destinations.');
    return loadAlerts(orgId);
  }, [orgId]);

  if (!orgId) {
    return (
      <div className="st-stack st-narrow">
        <SettingsError
          message="Open a workspace to set Slack and email alert destinations."
          onRetry={retry}
        />
      </div>
    );
  }
  if (state.phase === 'loading') {
    return (
      <div className="st-stack st-narrow">
        <SkeletonCard rows={3} />
        <SkeletonCard rows={3} />
        <SkeletonCard rows={1} />
      </div>
    );
  }
  if (state.phase === 'error') return <SettingsError message={state.error} onRetry={retry} />;

  return (
    <AlertsForm
      page={state.data}
      onSaved={next => setData(current => ({ ...current, alerts: next }))}
    />
  );
}

function AlertsForm({
  page,
  onSaved,
}: {
  page: AlertsPage;
  onSaved: (alerts: AlertDestinations) => void;
}) {
  const [slack, setSlack] = useState(page.alerts.slack_webhook_url);
  const [emailsText, setEmailsText] = useState(emailsFieldValue(page.alerts.emails));
  const [notifyBroken, setNotifyBroken] = useState(page.alerts.notify_broken_variables);
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'testing'>('idle');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const disabled = !page.canEdit || status === 'saving' || status === 'testing';

  const draft = (): AlertDestinations => ({
    slack_webhook_url: slack.trim(),
    emails: parseAlertEmails(emailsText),
    notify_broken_variables: notifyBroken,
  });

  const save = async (patch?: Partial<AlertDestinations>, quiet = false): Promise<boolean> => {
    const next = { ...draft(), ...patch };
    if (!isSlackWebhookUrl(next.slack_webhook_url)) {
      setError('Slack webhook must be an https://hooks.slack.com/services/… URL.');
      return false;
    }
    setStatus('saving');
    setError('');
    if (!quiet) setNote('');
    try {
      const pageRes = await flowJson<{ alerts?: AlertDestinations }>(
        `/api/organizations/${page.orgId}/alerts`,
        { method: 'PUT', body: JSON.stringify(next) }
      );
      const saved = normalizeAlertDestinations(pageRes.alerts || next);
      setSlack(saved.slack_webhook_url);
      setEmailsText(emailsFieldValue(saved.emails));
      setNotifyBroken(saved.notify_broken_variables);
      onSaved(saved);
      setStatus('saved');
      if (!quiet) setNote('Saved');
      return true;
    } catch (err) {
      setError(errorText(err, 'Alert destinations were not saved.'));
      setStatus('idle');
      return false;
    }
  };

  const sendTest = async () => {
    setStatus('testing');
    setError('');
    setNote('');
    try {
      // Persist the draft first so the test uses what is on screen.
      const saved = await save(undefined, true);
      if (!saved) return;
      const result = await flowJson<{ ok?: boolean; slack?: boolean; email?: boolean }>(
        `/api/organizations/${page.orgId}/alerts/test`,
        { method: 'POST', body: '{}' }
      );
      if (!result.ok) {
        setError('Nothing was sent. Check the webhook and email list.');
        setStatus('idle');
        return;
      }
      const parts = [result.slack ? 'Slack' : null, result.email ? 'email' : null].filter(Boolean);
      setNote(`Test sent to ${parts.join(' and ') || 'destinations'}.`);
      setStatus('saved');
    } catch (err) {
      setError(errorText(err, 'The test alert was not sent.'));
      setStatus('idle');
    }
  };

  return (
    <div className="st-stack st-narrow">
      <section className="st-card st-section">
        <header className="st-section-head">
          <h2 className="st-section-title">Slack</h2>
          <p className="st-section-sub">
            Post to a channel when a derived variable breaks after a new wave.
          </p>
        </header>
        <div className="st-section-body">
          <label className="st-field">
            <span>Incoming webhook URL</span>
            <Input
              value={slack}
              disabled={disabled}
              placeholder="https://hooks.slack.com/services/…"
              onChange={event => {
                setSlack(event.target.value);
                setStatus('idle');
                setNote('');
              }}
              autoComplete="off"
              spellCheck={false}
            />
            <small>
              Create an Incoming Webhook in Slack, then paste the URL here. Leave blank to skip
              Slack.
            </small>
          </label>
        </div>
        <footer className="st-section-foot">
          {error ? <span className="flow-error">{error}</span> : null}
          {note && status === 'saved' ? <span className="st-note">{note}</span> : null}
          <div className="st-alerts-foot-actions">
            <Button
              className="st-btn"
              type="button"
              disabled={disabled}
              onClick={() => void sendTest()}
            >
              {status === 'testing' ? 'Sending…' : 'Send test'}
            </Button>
            <Button
              className="st-btn primary"
              type="button"
              disabled={disabled}
              onClick={() => void save()}
            >
              {status === 'saving' ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </footer>
      </section>

      <section className="st-card st-section">
        <header className="st-section-head">
          <h2 className="st-section-title">Email</h2>
          <p className="st-section-sub">
            Send the same alert to people who watch this workspace&apos;s trackers.
          </p>
        </header>
        <div className="st-section-body">
          <label className="st-field">
            <span>Recipients</span>
            <Input
              value={emailsText}
              disabled={disabled}
              placeholder="ops@example.com, tracker@example.com"
              onChange={event => {
                setEmailsText(event.target.value);
                setStatus('idle');
                setNote('');
              }}
              autoComplete="off"
            />
            <small>Comma-separated. Leave blank to skip email.</small>
          </label>
        </div>
        <footer className="st-section-foot">
          <div className="st-alerts-foot-actions">
            <Button
              className="st-btn"
              type="button"
              disabled={disabled}
              onClick={() => void sendTest()}
            >
              Send test
            </Button>
            <Button
              className="st-btn primary"
              type="button"
              disabled={disabled}
              onClick={() => void save()}
            >
              Save
            </Button>
          </div>
        </footer>
      </section>

      <section className="st-card st-section">
        <header className="st-section-head">
          <h2 className="st-section-title">When to alert</h2>
          <p className="st-section-sub">
            Fired when you refresh a report with a new wave — not only in the dialog.
          </p>
        </header>
        <div className="st-section-body">
          <div className="st-alerts-when-row">
            <div>
              <p className="st-row-title">Broken derived variables</p>
              <p className="st-row-sub">
                Source missing, answers recoded, or a chain that depends on one that broke
              </p>
            </div>
            <button
              type="button"
              className="st-alerts-toggle"
              data-on={notifyBroken ? 'true' : undefined}
              aria-pressed={notifyBroken}
              aria-label="Broken derived variables"
              disabled={disabled}
              onClick={() => {
                const next = !notifyBroken;
                setNotifyBroken(next);
                void save({ notify_broken_variables: next });
              }}
            >
              <span className="st-alerts-toggle-knob" />
            </button>
          </div>
        </div>
      </section>

      {!page.canEdit ? (
        <p className="st-note">Only a workspace owner can change alert destinations.</p>
      ) : null}
    </div>
  );
}
