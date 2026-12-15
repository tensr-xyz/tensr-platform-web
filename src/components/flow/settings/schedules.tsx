'use client';

import { useState } from 'react';
import { flowJson } from '@/lib/flow-api';
import { Button } from '@/components/ui/button';
import { ChoiceSelect } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { SettingsError, SkeletonCard } from './parts';
import { useLoad } from './use-load';
import './schedules.css';

export type SourceSchedule = {
  dataset_id: string;
  kind?: string;
  label?: string;
  filename?: string;
  cadence: string;
  refresh_hours?: number;
  republish?: boolean;
  mover_threshold_pts?: number;
  next_refresh_at?: string | null;
  dialect?: string;
};

const CADENCE_OPTIONS = [
  { value: 'off', label: 'Off' },
  { value: 'hourly', label: 'Hourly' },
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'on_open', label: 'On open' },
];

async function loadSchedules(): Promise<SourceSchedule[]> {
  const page = await flowJson<{ schedules?: SourceSchedule[] }>('/datasets/schedules');
  return Array.isArray(page.schedules) ? page.schedules : [];
}

/** Paper TEN-150 · Settings · Schedules — refresh connected sources on a timer. */
export function SettingsSchedules() {
  const { state, retry, setData } = useLoad(() => loadSchedules(), []);

  if (state.phase === 'loading') {
    return (
      <div className="st-stack st-narrow">
        <SkeletonCard rows={4} />
      </div>
    );
  }
  if (state.phase === 'error') return <SettingsError message={state.error} onRetry={retry} />;

  const rows = state.data;
  if (!rows.length) {
    return (
      <div className="st-stack st-narrow schedules-empty">
        <p className="flow-muted">
          No connected database sources yet. Import from Sources → Database, then set a cadence
          here.
        </p>
      </div>
    );
  }

  return (
    <div className="st-stack st-narrow schedules-list">
      <p className="flow-muted">
        Refresh connected sources hourly, daily, weekly, or when a project opens. Optionally
        republish and email when figures move past a threshold (email delivery shares TEN-175).
      </p>
      {rows.map(row => (
        <ScheduleCard
          key={row.dataset_id}
          row={row}
          onSaved={next =>
            setData(current =>
              current.map(item =>
                item.dataset_id === next.dataset_id ? { ...item, ...next } : item
              )
            )
          }
        />
      ))}
    </div>
  );
}

function ScheduleCard({
  row,
  onSaved,
}: {
  row: SourceSchedule;
  onSaved: (next: SourceSchedule) => void;
}) {
  const [cadence, setCadence] = useState(row.cadence || 'off');
  const [republish, setRepublish] = useState(Boolean(row.republish));
  const [threshold, setThreshold] = useState(String(row.mover_threshold_pts ?? 0));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dirty =
    cadence !== (row.cadence || 'off') ||
    republish !== Boolean(row.republish) ||
    Number(threshold || 0) !== Number(row.mover_threshold_pts || 0);

  const save = () => {
    if (busy || !dirty) return;
    setBusy(true);
    setError(null);
    flowJson<{ schedule?: SourceSchedule }>(`/datasets/${row.dataset_id}/schedule`, {
      method: 'PATCH',
      body: JSON.stringify({
        cadence,
        republish,
        mover_threshold_pts: Number(threshold || 0),
      }),
    })
      .then(result => {
        const schedule: Partial<SourceSchedule> = result.schedule || {};
        onSaved({
          ...row,
          cadence: String(schedule.cadence || cadence),
          republish: Boolean(schedule.republish ?? republish),
          mover_threshold_pts: Number(schedule.mover_threshold_pts ?? threshold ?? 0),
          refresh_hours: Number(schedule.refresh_hours ?? row.refresh_hours ?? 0),
          next_refresh_at: schedule.next_refresh_at ?? null,
        });
      })
      .catch(err => setError(err instanceof Error ? err.message : 'Could not save that schedule.'))
      .finally(() => setBusy(false));
  };

  return (
    <section className="schedules-card" aria-label={row.label || row.filename || 'Source'}>
      <header>
        <strong>{row.label || row.filename || 'Database source'}</strong>
        {row.dialect ? <span className="flow-muted">{row.dialect}</span> : null}
      </header>
      <label className="schedules-field">
        <span>Cadence</span>
        <ChoiceSelect
          aria-label={`Cadence for ${row.label || 'source'}`}
          value={cadence}
          options={CADENCE_OPTIONS}
          onValueChange={setCadence}
        />
      </label>
      <label className="schedules-field schedules-check">
        <Checkbox
          checked={republish}
          onCheckedChange={value => setRepublish(value === true)}
          aria-label="Republish after refresh"
        />
        <span>Republish after a refresh</span>
      </label>
      <label className="schedules-field">
        <span>Alert when a figure moves by (pts)</span>
        <Input
          type="number"
          min={0}
          step={0.1}
          value={threshold}
          onChange={event => setThreshold(event.target.value)}
          aria-label="Mover threshold points"
        />
      </label>
      {error ? <p role="alert">{error}</p> : null}
      <div className="schedules-actions">
        <Button type="button" className="flow-btn" disabled={!dirty || busy} onClick={save}>
          {busy ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </section>
  );
}
