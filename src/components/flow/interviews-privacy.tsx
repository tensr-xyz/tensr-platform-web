'use client';

import './interviews-privacy.css';
import { Switch } from '@/components/atoms/switch';
import { Button } from '@/components/ui/button';

export type InterviewPrivacySettings = {
  redact_names_phones_emails?: boolean;
  redact_addresses_employers?: boolean;
  pseudonyms_in_reports_exports?: boolean;
  media_delete_hours?: number;
  anonymise_from_file_codes?: boolean;
};

export type InterviewPrivacyParticipant = {
  real_name?: string;
  pseudonym?: string;
  display?: string;
  role?: string;
};

export type InterviewPrivacyPayload = {
  settings?: InterviewPrivacySettings;
  participants?: InterviewPrivacyParticipant[];
  workspace_types?: string[];
  redaction_count?: number;
  region_note?: string;
  visibility_note?: string;
};

export function defaultPrivacyPayload(): InterviewPrivacyPayload {
  return {
    settings: {
      redact_names_phones_emails: true,
      redact_addresses_employers: true,
      pseudonyms_in_reports_exports: true,
      media_delete_hours: 24,
      anonymise_from_file_codes: true,
    },
    participants: [],
    workspace_types: ['name', 'email', 'phone'],
    redaction_count: 0,
    region_note:
      'Files stay in the EU. Audio is sent to the transcription service only, deleted there after 24 hours.',
    visibility_note:
      'Only you and editors see real names. Viewers and shared reports see pseudonyms.',
  };
}

export function InterviewsPrivacyPanel({
  privacy,
  onToggle,
  readOnly = false,
}: {
  privacy: InterviewPrivacyPayload;
  onToggle: (key: keyof InterviewPrivacySettings, value: boolean) => void;
  readOnly?: boolean;
}) {
  const settings = privacy.settings || defaultPrivacyPayload().settings!;
  const participants = privacy.participants || [];
  const count = Number(privacy.redaction_count || 0);
  return (
    <aside className="interviews-privacy" data-testid="interviews-privacy-panel">
      <div className="interviews-privacy-head">
        <span className="interviews-privacy-kicker">
          Project setting · applies to every interview
        </span>
        <strong>Privacy before analysis</strong>
      </div>
      <div className="interviews-privacy-toggles">
        <label className="interviews-privacy-row">
          <span>Redact names, phones, emails</span>
          <Switch
            checked={settings.redact_names_phones_emails !== false}
            disabled={readOnly}
            onCheckedChange={value => onToggle('redact_names_phones_emails', value)}
            aria-label="Redact names, phones, emails"
          />
        </label>
        <label className="interviews-privacy-row">
          <span>Redact addresses and employers</span>
          <Switch
            checked={settings.redact_addresses_employers !== false}
            disabled={readOnly}
            onCheckedChange={value => onToggle('redact_addresses_employers', value)}
            aria-label="Redact addresses and employers"
          />
        </label>
        <label className="interviews-privacy-row">
          <span>Pseudonyms in reports and exports</span>
          <Switch
            checked={settings.pseudonyms_in_reports_exports !== false}
            disabled={readOnly}
            onCheckedChange={value => onToggle('pseudonyms_in_reports_exports', value)}
            aria-label="Pseudonyms in reports and exports"
          />
        </label>
      </div>
      <div className="interviews-privacy-map">
        <span className="interviews-privacy-kicker">Pseudonyms</span>
        {participants.length ? (
          <div
            className="interviews-privacy-map-list"
            data-testid="interviews-privacy-pseudonym-list"
          >
            {participants.map(row => (
              <div key={`${row.pseudonym}-${row.real_name}`} className="interviews-privacy-map-row">
                <span>{row.real_name}</span>
                <span>→ {row.display || row.pseudonym}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="interviews-privacy-empty">Pseudonyms appear after speakers are labelled.</p>
        )}
        <Button type="button" className="interviews-privacy-edit" disabled>
          Edit list · {count} redaction{count === 1 ? '' : 's'} so far
        </Button>
      </div>
      <div className="interviews-privacy-notes">
        <p>{privacy.region_note || defaultPrivacyPayload().region_note}</p>
        <p>{privacy.visibility_note || defaultPrivacyPayload().visibility_note}</p>
      </div>
      <div className="interviews-privacy-foot">
        Interviewer turns are context only. They&apos;re never quoted or counted.
      </div>
    </aside>
  );
}
