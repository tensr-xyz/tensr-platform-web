/** Workspace alert destinations (TEN-175 Settings → Alerts). */

export type AlertDestinations = {
  slack_webhook_url: string;
  emails: string[];
  notify_broken_variables: boolean;
};

export const DEFAULT_ALERT_DESTINATIONS: AlertDestinations = {
  slack_webhook_url: '',
  emails: [],
  notify_broken_variables: true,
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Split a typed list into unique lowercased emails. */
export function parseAlertEmails(raw: string | string[] | null | undefined): string[] {
  const parts = Array.isArray(raw)
    ? raw.map(item => String(item))
    : String(raw || '').split(/[,;]+/);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of parts) {
    const email = part.trim().toLowerCase();
    if (!email || !EMAIL_RE.test(email) || seen.has(email)) continue;
    seen.add(email);
    out.push(email);
  }
  return out;
}

export function emailsFieldValue(emails: string[]): string {
  return emails.join(', ');
}

export function isSlackWebhookUrl(url: string): boolean {
  const text = url.trim();
  if (!text) return true;
  try {
    const parsed = new URL(text);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname === 'hooks.slack.com' &&
      parsed.pathname.startsWith('/services/')
    );
  } catch {
    return false;
  }
}

export function normalizeAlertDestinations(raw: unknown): AlertDestinations {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const notify = src.notify_broken_variables;
  return {
    slack_webhook_url: String(src.slack_webhook_url || '').trim(),
    emails: parseAlertEmails(
      Array.isArray(src.emails) ? (src.emails as string[]) : String(src.emails || '')
    ),
    notify_broken_variables:
      notify === false || notify === 0 || notify === 'false' || notify === 'off' ? false : true,
  };
}
