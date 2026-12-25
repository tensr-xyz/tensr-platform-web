'use client';

/**
 * TEN-206 C6–C8: Report → New from template gallery (Paper artboard
 * "TEN-206 · Report · New from template gallery").
 */

import { useEffect, useMemo, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { flowJson } from '@/lib/flow-api';

import './report-template-gallery.css';
import { Input } from '@/components/ui/input';
import { Loader } from '@/components/molecules/loading';

export type ReportTemplateGroup = {
  name: string;
  label: string;
  question?: string;
  kind?: string;
  filter?: Record<string, unknown>;
};

export type ReportTemplateRow = {
  id: string;
  name: string;
  description: string;
  available: boolean;
  reason: string;
  audiences?: ReportTemplateGroup[];
  min_groups?: number;
  max_groups?: number;
};

type Step = 'pick' | 'audience' | 'groups';

function groupLabel(row: ReportTemplateGroup): string {
  const answer = row.label || row.name;
  const question = String(row.question || '').trim();
  if (question && question.toLowerCase() !== answer.toLowerCase()) return `${question}: ${answer}`;
  return answer;
}

function groupMatches(row: ReportTemplateGroup, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return groupLabel(row).toLowerCase().includes(needle) || row.name.toLowerCase().includes(needle);
}

function TemplateThumb({ kind }: { kind: string }) {
  const bars = kind === 'comparison' ? [18, 28, 14, 24] : [26, 16, 22];
  return (
    <span className="report-template-gallery-thumb" aria-hidden="true" data-kind={kind}>
      {bars.map((height, index) => (
        <span
          key={`${kind}-${index}`}
          className="report-template-gallery-thumb-bar"
          style={{ height }}
        />
      ))}
    </span>
  );
}

export function ReportTemplateGallery({
  open,
  onOpenChange,
  datasetId,
  onBuilt,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  datasetId: string;
  onBuilt?: (result: {
    template: string;
    pagesAdded: number;
    section?: string;
    document?: Record<string, unknown>;
  }) => void;
}) {
  const [templates, setTemplates] = useState<ReportTemplateRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [step, setStep] = useState<Step>('pick');
  const [picked, setPicked] = useState<ReportTemplateRow | null>(null);
  const [audienceName, setAudienceName] = useState('');
  const [groupNames, setGroupNames] = useState<string[]>([]);
  const [audienceQuery, setAudienceQuery] = useState('');
  const [groupQuery, setGroupQuery] = useState('');

  useEffect(() => {
    if (!open || !datasetId) return;
    let cancelled = false;
    setLoading(true);
    setError('');
    setStep('pick');
    setPicked(null);
    setAudienceName('');
    setGroupNames([]);
    setAudienceQuery('');
    setGroupQuery('');
    void flowJson<{ templates?: ReportTemplateRow[] }>(`/datasets/${datasetId}/report/templates`)
      .then(page => {
        if (cancelled) return;
        setTemplates(Array.isArray(page.templates) ? page.templates : []);
      })
      .catch(err => {
        if (cancelled) return;
        setError(String(err instanceof Error ? err.message : err));
        setTemplates([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, datasetId]);

  const audiences = useMemo(() => picked?.audiences || [], [picked]);
  const shownAudiences = useMemo(
    () => audiences.filter(row => groupMatches(row, audienceQuery)),
    [audiences, audienceQuery]
  );
  const shownGroups = useMemo(
    () => audiences.filter(row => groupMatches(row, groupQuery)),
    [audiences, groupQuery]
  );

  const continueEnabled = useMemo(() => {
    if (!picked?.available) return false;
    if (step === 'pick') return true;
    if (step === 'audience') return Boolean(audienceName);
    if (step === 'groups') {
      const min = picked.min_groups || 2;
      const max = picked.max_groups || 4;
      return groupNames.length >= min && groupNames.length <= max;
    }
    return false;
  }, [picked, step, audienceName, groupNames]);

  const onContinue = async () => {
    if (!picked?.available || !datasetId) return;
    if (step === 'pick') {
      if (picked.id === 'audience_profile') {
        setStep('audience');
        return;
      }
      if (picked.id === 'comparison') {
        setStep('groups');
        return;
      }
      return;
    }
    setBusy(true);
    setError('');
    try {
      if (picked.id === 'audience_profile') {
        const group = audiences.find(row => row.name === audienceName);
        const body =
          group?.filter && Object.keys(group.filter).length
            ? { filter: group.filter, filter_label: group.label || group.name }
            : { audience: audienceName };
        const built = await flowJson<{
          pages_added?: number;
          section?: string;
          document?: Record<string, unknown>;
        }>(`/datasets/${datasetId}/report/templates/audience-profile`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        onBuilt?.({
          template: 'audience_profile',
          pagesAdded: Number(built.pages_added || 0),
          section: built.section,
          document: built.document,
        });
      } else {
        const groups = groupNames.map(name => {
          const row = audiences.find(item => item.name === name);
          if (row?.filter && Object.keys(row.filter).length) {
            return { name: row.name, label: row.label || row.name, filter: row.filter };
          }
          return name;
        });
        const built = await flowJson<{
          pages_added?: number;
          section?: string;
          document?: Record<string, unknown>;
        }>(`/datasets/${datasetId}/report/templates/comparison`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ audiences: groups }),
        });
        onBuilt?.({
          template: 'comparison',
          pagesAdded: Number(built.pages_added || 0),
          section: built.section,
          document: built.document,
        });
      }
      onOpenChange(false);
    } catch (err) {
      setError(String(err instanceof Error ? err.message : err));
    } finally {
      setBusy(false);
    }
  };

  const toggleGroup = (name: string) => {
    const max = picked?.max_groups || 4;
    setGroupNames(current => {
      if (current.includes(name)) return current.filter(item => item !== name);
      if (current.length >= max) return current;
      return [...current, name];
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="report-template-gallery"
        data-testid="report-template-gallery"
        aria-describedby="report-template-gallery-desc"
      >
        <DialogHeader>
          <DialogTitle>New from template</DialogTitle>
          <DialogDescription id="report-template-gallery-desc">
            Build report pages from a saved audience, segment or filter. Templates this file cannot
            support stay visible with the reason.
          </DialogDescription>
        </DialogHeader>

        {loading ? <Loader centered size="sm" message="Loading templates" /> : null}
        {error ? <p className="flow-error">{error}</p> : null}

        {step === 'pick' ? (
          <div className="report-template-gallery-list" role="list">
            {templates.map(row => (
              <Button
                key={row.id}
                type="button"
                role="listitem"
                className="report-template-gallery-card"
                data-available={row.available ? 'true' : 'false'}
                data-active={picked?.id === row.id ? 'true' : 'false'}
                disabled={!row.available}
                onClick={() => setPicked(row)}
              >
                <TemplateThumb kind={row.id} />
                <span className="report-template-gallery-copy">
                  <span className="report-template-gallery-name">{row.name}</span>
                  <span className="report-template-gallery-desc">
                    {row.available ? row.description : row.reason || row.description}
                  </span>
                </span>
              </Button>
            ))}
          </div>
        ) : null}

        {step === 'audience' ? (
          <div className="report-template-gallery-pick">
            <p className="report-template-gallery-pick-label">Audience</p>
            <Input
              value={audienceQuery}
              placeholder="Search audiences"
              aria-label="Search audiences"
              onChange={event => setAudienceQuery(event.target.value)}
            />
            <div className="report-template-gallery-chips">
              {shownAudiences.map(row => (
                <Button
                  key={row.name}
                  type="button"
                  className="report-template-gallery-chip"
                  data-active={audienceName === row.name ? 'true' : 'false'}
                  onClick={() => setAudienceName(row.name)}
                >
                  {groupLabel(row)}
                </Button>
              ))}
            </div>
            {shownAudiences.length === 0 ? (
              <p className="report-template-gallery-empty">No audiences match that search.</p>
            ) : null}
          </div>
        ) : null}

        {step === 'groups' ? (
          <div className="report-template-gallery-pick">
            <p className="report-template-gallery-pick-label">
              Groups (2–{picked?.max_groups || 4})
            </p>
            <Input
              value={groupQuery}
              placeholder="Search groups"
              aria-label="Search groups"
              onChange={event => setGroupQuery(event.target.value)}
            />
            <div className="report-template-gallery-groups">
              {shownGroups.map(row => {
                const checked = groupNames.includes(row.name);
                return (
                  <label key={row.name} className="report-template-gallery-group">
                    <Checkbox
                      checked={checked}
                      onCheckedChange={() => toggleGroup(row.name)}
                      aria-label={groupLabel(row)}
                    />
                    <span>{groupLabel(row)}</span>
                  </label>
                );
              })}
            </div>
            {shownGroups.length === 0 ? (
              <p className="report-template-gallery-empty">No groups match that search.</p>
            ) : null}
          </div>
        ) : null}

        <DialogFooter>
          <Button type="button" className="flow-btn" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            className="flow-btn primary"
            disabled={!continueEnabled || busy || loading}
            onClick={() => void onContinue()}
          >
            {step === 'pick' ? 'Continue' : busy ? 'Building…' : 'Build pages'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
