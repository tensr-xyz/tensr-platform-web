'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { ChoiceSelect } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { flowJson } from '@/lib/flow-api';
import './participants-segments-screen.css';

export type ParticipantVoice = {
  interview_id: string;
  speaker_id: string;
  filename?: string;
};

export type ParticipantRow = {
  person_id: string;
  name?: string;
  role?: string;
  role_label?: string;
  confirmed?: boolean;
  confirmation_status?: string;
  name_suggestion?: string;
  name_suggestion_source?: string;
  files?: string[];
  files_label?: string;
  file_count?: number;
  segments?: Record<string, string>;
  segments_label?: string;
  segment_chips?: string[];
  merge_hint?: string | null;
  voices?: ParticipantVoice[];
  /** Survey link — same person-level state the no_survey_match edge reads. */
  matched?: boolean;
  match_status?: string;
  respondent_id?: string | null;
  match_method?: string | null;
};

export type FixChange = {
  id: string;
  interview_id: string;
  speaker_id: string;
  filename: string;
  from_name?: string;
  to_name?: string;
  to_role?: string;
  to_role_label?: string;
  from_role_label?: string;
  selected?: boolean;
  kind?: string;
  already_set?: boolean;
  status_label?: string;
};

export type MergeOffer = {
  name?: string;
  count?: number;
  person_ids?: string[];
  label?: string;
};

/** Example instruction shown as placeholder only — never as the field value. */
export const FIX_NAMES_PLACEHOLDER =
  'e.g. The moderator is Dana in every file. Prefix participants with the session code from the file name.';

export const FIX_PREVIEW_VISIBLE = 4;

export type ChatSuggestion = {
  match: string;
  segments: Record<string, string>;
  selected?: boolean;
};

export type ParticipantsPage = {
  participants?: ParticipantRow[];
  speaker_count?: number;
  file_count?: number;
  confirmed_count?: number;
  unconfirmed_count?: number;
  summary?: string;
  duplicate_merge_count?: number;
  segment_values?: Record<string, string[]>;
};

export function participantStatusLabel(row: ParticipantRow): string {
  if (row.confirmation_status) return row.confirmation_status;
  return row.confirmed ? 'Confirmed' : 'Unconfirmed';
}

export function participantRoleLabel(row: ParticipantRow): string {
  if (row.role_label) return row.role_label;
  const role = String(row.role || '').toLowerCase();
  if (role === 'interviewer' || role === 'researcher') return 'Researcher';
  if (role === 'participant') return 'Participant';
  if (role === 'translator') return 'Translator';
  return 'Unknown';
}

export function selectedChangeCount(changes: FixChange[]): number {
  return changes.filter(change => change.selected !== false && !change.already_set).length;
}

export function groupChangesByFile(changes: FixChange[]): [string, FixChange[]][] {
  const byFile = new Map<string, FixChange[]>();
  for (const change of changes) {
    const key = change.filename || 'File';
    const rows = byFile.get(key) || [];
    rows.push(change);
    byFile.set(key, rows);
  }
  return Array.from(byFile.entries());
}

export function visibleFixFiles(
  byFile: [string, FixChange[]][],
  expanded: boolean,
  limit = FIX_PREVIEW_VISIBLE
): [string, FixChange[]][] {
  if (expanded || byFile.length <= limit) return byFile;
  return byFile.slice(0, limit);
}

export function segmentFilterChoices(
  segmentValues: Record<string, string[]> | undefined,
  segmentLabel: string
): { value: string; label: string }[] {
  const values = segmentValues?.[segmentLabel] || [];
  return [
    { value: '', label: segmentLabel || 'Segment' },
    ...values.map(value => ({ value, label: value })),
  ];
}

export function availableSegmentLabels(
  segmentValues: Record<string, string[]> | undefined
): string[] {
  return Object.keys(segmentValues || {});
}

const DERIVED_SEGMENT =
  /\((?:centred|z-score|rank|0[–-]1)(?: within respondent)?\)|^(?:Log of |Square root of )|share of the respondent/i;

/** Helper columns Tensr made (centred, z-score, rank, 0–1, log) stay behind More. */
export function isDerivedSegmentLabel(label: string): boolean {
  return DERIVED_SEGMENT.test(String(label || '').trim());
}

/** Show a segment chip value at 2 decimal places when it is a raw float. */
export function formatSegmentChip(chip: string): string {
  const text = String(chip || '');
  const split = text.lastIndexOf(': ');
  if (split < 0) return text;
  const label = text.slice(0, split);
  const value = text.slice(split + 2).trim();
  if (!/^-?\d+\.\d+$/.test(value)) return text;
  const number = Number(value);
  if (!Number.isFinite(number)) return text;
  return `${label}: ${number.toFixed(2)}`;
}

export function splitSegmentChips(chips: string[] | undefined): {
  shown: string[];
  derived: string[];
} {
  const shown: string[] = [];
  const derived: string[] = [];
  for (const chip of chips || []) {
    const formatted = formatSegmentChip(chip);
    const label = formatted.includes(': ')
      ? formatted.slice(0, formatted.lastIndexOf(': '))
      : formatted;
    if (isDerivedSegmentLabel(label)) derived.push(formatted);
    else shown.push(formatted);
  }
  return { shown, derived };
}

export type InterviewsSection = 'concepts' | 'grids' | 'content-report';

export function ParticipantsSegmentsScreen({
  projectId,
  interviewCount = 0,
  canEdit = true,
  onBackToInterviews,
  onOpenSection,
}: {
  projectId: string;
  interviewCount?: number;
  canEdit?: boolean;
  onBackToInterviews?: () => void;
  onOpenSection?: (section: InterviewsSection) => void;
}) {
  const [page, setPage] = useState<ParticipantsPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [fixOpen, setFixOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [handOpen, setHandOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [instruction, setInstruction] = useState('');
  const [changes, setChanges] = useState<FixChange[]>([]);
  const [previewLabel, setPreviewLabel] = useState('');
  const [previewExpanded, setPreviewExpanded] = useState(false);
  const [mergeOffer, setMergeOffer] = useState<MergeOffer | null>(null);
  const [applySummary, setApplySummary] = useState('');
  const [mappingReason, setMappingReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [segmentLabel, setSegmentLabel] = useState('');
  const [segmentValue, setSegmentValue] = useState('');
  const [handLabel, setHandLabel] = useState('');
  const [handValue, setHandValue] = useState('');
  const [chatAnswer, setChatAnswer] = useState('');
  const [chatSuggestions, setChatSuggestions] = useState<ChatSuggestion[]>([]);
  const [sheetStatus, setSheetStatus] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const load = (segment?: string, value?: string) => {
    const params = new URLSearchParams();
    if (segment && value) {
      params.set('segment', segment);
      params.set('value', value);
    }
    const qs = params.toString();
    const path = `/api/projects/${projectId}/interview-participants${qs ? `?${qs}` : ''}`;
    void flowJson<ParticipantsPage>(path)
      .then(next => {
        setPage(next);
        setError(null);
      })
      .catch(err => {
        setPage({ participants: [] });
        setError(err instanceof Error ? err.message : 'Could not load participants');
      });
  };

  useEffect(() => {
    load(segmentLabel || undefined, segmentValue || undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, segmentLabel, segmentValue]);

  const rows = page?.participants || [];
  const selectedRows = useMemo(
    () => rows.filter(row => selected.has(row.person_id)),
    [rows, selected]
  );

  const toggle = (personId: string) => {
    setSelected(current => {
      const next = new Set(current);
      if (next.has(personId)) next.delete(personId);
      else next.add(personId);
      return next;
    });
  };

  const runPreview = () => {
    setBusy(true);
    setApplySummary('');
    setMappingReason('');
    setPreviewExpanded(false);
    void flowJson<{
      changes?: FixChange[];
      preview_label?: string;
      change_count?: number;
      reason?: string;
      reason_code?: string;
      merge_offer?: MergeOffer | null;
    }>(`/api/projects/${projectId}/interview-speakers/fix-preview`, {
      method: 'POST',
      body: JSON.stringify({ instruction }),
    })
      .then(body => {
        setChanges(
          (body.changes || []).map(change => ({
            ...change,
            selected: change.already_set ? false : change.selected !== false,
          }))
        );
        setMergeOffer(body.merge_offer || null);
        const reason = body.reason_code ? body.reason || body.preview_label || '' : '';
        setMappingReason(reason);
        setPreviewLabel(
          reason ||
            body.preview_label ||
            `Preview · ${body.change_count || 0} changes · nothing is written until you apply`
        );
        setFixOpen(true);
      })
      .catch(err => setError(err instanceof Error ? err.message : 'Preview failed'))
      .finally(() => setBusy(false));
  };

  const applySelected = () => {
    const selectedIds = changes.filter(c => c.selected !== false && !c.already_set).map(c => c.id);
    setBusy(true);
    void flowJson<{
      applied_count?: number;
      summary?: string;
      participants?: ParticipantsPage;
    }>(`/api/projects/${projectId}/interview-speakers/fix-apply`, {
      method: 'POST',
      body: JSON.stringify({ changes, selected_ids: selectedIds }),
    })
      .then(body => {
        const summary =
          body.summary ||
          `Applied ${body.applied_count || selectedIds.length} change${
            (body.applied_count || selectedIds.length) === 1 ? '' : 's'
          }`;
        setApplySummary(summary);
        setChanges([]);
        setPreviewLabel('');
        if (body.participants) setPage(body.participants);
        else load(segmentLabel || undefined, segmentValue || undefined);
      })
      .catch(err => setError(err instanceof Error ? err.message : 'Apply failed'))
      .finally(() => setBusy(false));
  };

  const mergeDuplicatesOffer = () => {
    const ids = mergeOffer?.person_ids || [];
    if (ids.length < 2) return;
    setBusy(true);
    void flowJson(`/api/projects/${projectId}/interview-speakers/merge`, {
      method: 'POST',
      body: JSON.stringify({ person_ids: ids }),
    })
      .then(() => {
        setMergeOffer(null);
        load(segmentLabel || undefined, segmentValue || undefined);
      })
      .catch(err => setError(err instanceof Error ? err.message : 'Merge failed'))
      .finally(() => setBusy(false));
  };

  const confirmVoices = (voices: ParticipantVoice[]) => {
    if (!voices.length) return;
    setBusy(true);
    void flowJson(`/api/projects/${projectId}/interview-speakers/confirm`, {
      method: 'POST',
      body: JSON.stringify({ voices, confirmed: true }),
    })
      .then(() => {
        setSelected(new Set());
        load(segmentLabel || undefined, segmentValue || undefined);
      })
      .catch(err => setError(err instanceof Error ? err.message : 'Confirm failed'))
      .finally(() => setBusy(false));
  };

  const confirmSelected = () => {
    confirmVoices(selectedRows.flatMap(row => row.voices || []));
  };

  const confirmAllUnconfirmed = () => {
    const voices = rows
      .filter(row => participantStatusLabel(row) === 'Unconfirmed')
      .flatMap(row => row.voices || []);
    confirmVoices(voices);
  };

  const mergeSelected = () => {
    const ids = selectedRows.map(row => row.person_id);
    if (ids.length < 2) return;
    setBusy(true);
    void flowJson(`/api/projects/${projectId}/interview-speakers/merge`, {
      method: 'POST',
      body: JSON.stringify({ person_ids: ids }),
    })
      .then(() => {
        setSelected(new Set());
        load(segmentLabel || undefined, segmentValue || undefined);
      })
      .catch(err => setError(err instanceof Error ? err.message : 'Merge failed'))
      .finally(() => setBusy(false));
  };

  const uploadSheet = (file: File) => {
    setBusy(true);
    setSheetStatus('');
    const body = new FormData();
    body.append('upload', file);
    void flowJson<{
      updated_count?: number;
      segment_labels?: string[];
      participants?: ParticipantsPage;
    }>(`/api/projects/${projectId}/interview-participants/segments-from-sheet`, {
      method: 'POST',
      body,
    })
      .then(result => {
        const labels = result.segment_labels || [];
        setSheetStatus(`Applied ${result.updated_count || 0} · ${labels.join(', ') || 'segments'}`);
        if (labels[0]) {
          setSegmentLabel(labels[0]);
          setSegmentValue('');
        }
        if (result.participants) setPage(result.participants);
        else load();
        setSheetOpen(false);
      })
      .catch(err => setError(err instanceof Error ? err.message : 'Sheet upload failed'))
      .finally(() => setBusy(false));
  };

  const saveHandSegments = () => {
    const label = handLabel.trim();
    const value = handValue.trim();
    if (!label || !value || selectedRows.length === 0) return;
    setBusy(true);
    void flowJson(`/api/projects/${projectId}/interview-participants/segments`, {
      method: 'POST',
      body: JSON.stringify({
        updates: selectedRows.map(row => ({
          person_id: row.person_id,
          segments: { [label]: value },
        })),
      }),
    })
      .then(() => {
        setHandOpen(false);
        setHandLabel('');
        setHandValue('');
        setSelected(new Set());
        setSegmentLabel(label);
        setSegmentValue('');
        load();
      })
      .catch(err => setError(err instanceof Error ? err.message : 'Could not save segments'))
      .finally(() => setBusy(false));
  };

  const previewChatSuggestions = () => {
    setBusy(true);
    void flowJson<{
      suggestions?: ChatSuggestion[];
      preview_label?: string;
    }>(`/api/projects/${projectId}/interview-participants/segments-from-chat`, {
      method: 'POST',
      body: JSON.stringify({ answer_text: chatAnswer, apply: false }),
    })
      .then(body => {
        setChatSuggestions((body.suggestions || []).map(row => ({ ...row, selected: true })));
        setPreviewLabel(body.preview_label || '');
      })
      .catch(err => setError(err instanceof Error ? err.message : 'Could not parse suggestions'))
      .finally(() => setBusy(false));
  };

  const applyChatSuggestions = () => {
    const selectedMatches = chatSuggestions
      .filter(row => row.selected !== false)
      .map(row => row.match);
    setBusy(true);
    void flowJson<{
      updated_count?: number;
      segment_labels?: string[];
      participants?: ParticipantsPage;
    }>(`/api/projects/${projectId}/interview-participants/segments-from-chat`, {
      method: 'POST',
      body: JSON.stringify({
        answer_text: chatAnswer,
        suggestions: chatSuggestions,
        selected_matches: selectedMatches,
        apply: true,
      }),
    })
      .then(result => {
        setChatOpen(false);
        setChatSuggestions([]);
        const labels = result.segment_labels || [];
        if (labels[0]) {
          setSegmentLabel(labels[0]);
          setSegmentValue('');
        }
        if (result.participants) setPage(result.participants);
        else load();
      })
      .catch(err => setError(err instanceof Error ? err.message : 'Could not apply suggestions'))
      .finally(() => setBusy(false));
  };

  const byFile = useMemo(() => groupChangesByFile(changes), [changes]);
  const visibleFiles = useMemo(
    () => visibleFixFiles(byFile, previewExpanded),
    [byFile, previewExpanded]
  );
  const hiddenFileCount = Math.max(0, byFile.length - FIX_PREVIEW_VISIBLE);

  const tickCount = selectedChangeCount(changes);
  const duplicateCount = page?.duplicate_merge_count || 0;
  const unconfirmedCount =
    page?.unconfirmed_count ??
    rows.filter(row => participantStatusLabel(row) === 'Unconfirmed').length;
  const segmentLabels = availableSegmentLabels(page?.segment_values).filter(
    label => !isDerivedSegmentLabel(label)
  );
  const valueChoices = segmentFilterChoices(page?.segment_values, segmentLabel);

  return (
    <div className="participants-shell">
      <aside className="participants-nav" aria-label="Interviews sections">
        <Button
          type="button"
          className="participants-nav-item"
          data-active="false"
          onClick={() => onBackToInterviews?.()}
        >
          <span>Interviews</span>
          <span className="participants-nav-count">{interviewCount || page?.file_count || 0}</span>
        </Button>
        <Button type="button" className="participants-nav-item" data-active="true">
          <span>Participants</span>
          <span className="participants-nav-count">{page?.speaker_count || rows.length}</span>
        </Button>
        <Button
          type="button"
          className="participants-nav-item"
          data-testid="participants-concepts-nav"
          onClick={() => onOpenSection?.('concepts')}
        >
          <span>Concepts</span>
        </Button>
        <Button
          type="button"
          className="participants-nav-item"
          data-testid="participants-grids-nav"
          onClick={() => onOpenSection?.('grids')}
        >
          <span>Grids</span>
        </Button>
        <Button
          type="button"
          className="participants-nav-item"
          data-testid="participants-content-report-nav"
          onClick={() => onOpenSection?.('content-report')}
        >
          <span>Content report</span>
        </Button>
        <Button
          type="button"
          className="participants-nav-item"
          data-testid="participants-quote-finder-nav"
          onClick={() => {
            if (typeof window !== 'undefined') {
              window.location.href = `/flow/p/${projectId}/interviews?section=interviews&view=quote-finder`;
            }
          }}
        >
          <span>Quote Finder</span>
        </Button>
      </aside>

      <div className="participants-main">
        <div className="participants-head">
          <div>
            <p className="participants-kicker">
              {page?.summary || 'Speakers · only confirmed speakers are analysed'}
            </p>
            <h2 className="participants-title">Participants and segments</h2>
          </div>
          <div className="participants-actions">
            {canEdit && unconfirmedCount > 0 ? (
              <Button
                type="button"
                className="participants-chip"
                disabled={busy}
                onClick={confirmAllUnconfirmed}
                aria-label={`Confirm ${unconfirmedCount} unconfirmed`}
              >
                Confirm {unconfirmedCount} unconfirmed
              </Button>
            ) : null}
            {canEdit ? (
              <Button
                type="button"
                className="participants-chip"
                disabled={duplicateCount < 2 && selected.size < 2}
                onClick={mergeSelected}
              >
                Merge duplicates{duplicateCount ? ` · ${duplicateCount}` : ''}
              </Button>
            ) : null}
            {canEdit ? (
              <Button
                type="button"
                className="participants-chip"
                onClick={() => {
                  setSheetOpen(true);
                  setFixOpen(false);
                  setChatOpen(false);
                  setHandOpen(false);
                }}
              >
                Segments from sheet
              </Button>
            ) : null}
            <Button type="button" className="participants-chip" disabled>
              Group by file
            </Button>
          </div>
        </div>

        <div className="participants-filters">
          <label className="participants-filter">
            <span className="participants-head-muted">Segment</span>
            <ChoiceSelect
              aria-label="Segment"
              value={segmentLabel}
              onValueChange={value => {
                setSegmentLabel(value);
                setSegmentValue('');
              }}
              options={[
                { value: '', label: 'All segments' },
                ...segmentLabels.map(label => ({ value: label, label })),
              ]}
              noun="segment"
            />
          </label>
          <label className="participants-filter">
            <span className="participants-head-muted">Value</span>
            <ChoiceSelect
              aria-label={segmentLabel || 'Segment value'}
              value={segmentValue}
              disabled={!segmentLabel}
              onValueChange={setSegmentValue}
              options={valueChoices.map(choice => ({
                value: choice.value,
                label: choice.value ? choice.label : 'All values',
              }))}
              noun="value"
            />
          </label>
          {sheetStatus ? <p className="participants-kicker">{sheetStatus}</p> : null}
        </div>

        {error ? <p className="participants-kicker">{error}</p> : null}

        <div className="participants-table" role="table" aria-label="Participants and segments">
          <div className="participants-row participants-row-head" role="row">
            <div className="participants-check" />
            <div className="participants-col-speaker participants-head-muted">Speaker</div>
            <div className="participants-col-role participants-head-muted">Role</div>
            <div className="participants-col-files participants-head-muted">Files</div>
            <div className="participants-col-segments participants-head-muted">Segments</div>
            <div className="participants-col-status participants-head-muted">Status</div>
          </div>
          {rows.map(row => {
            const role = participantRoleLabel(row);
            const status = participantStatusLabel(row);
            const unconfirmed = status === 'Unconfirmed';
            return (
              <div
                key={row.person_id}
                className="participants-row"
                role="row"
                data-selected={selected.has(row.person_id) ? 'true' : 'false'}
              >
                <div className="participants-check">
                  {canEdit ? (
                    <Checkbox
                      aria-label={`Select ${row.name || 'speaker'}`}
                      checked={selected.has(row.person_id)}
                      onCheckedChange={() => toggle(row.person_id)}
                    />
                  ) : null}
                </div>
                <div className="participants-col-speaker">
                  <span>{row.name || 'Speaker'}</span>
                  {row.merge_hint ? (
                    <span className="participants-merge-hint">{row.merge_hint}</span>
                  ) : null}
                </div>
                <div
                  className="participants-col-role"
                  data-unknown={role === 'Unknown' ? 'true' : 'false'}
                  data-researcher={role === 'Researcher' ? 'true' : 'false'}
                >
                  {role}
                </div>
                <div className="participants-col-files">{row.files_label || '—'}</div>
                <div className="participants-col-segments">
                  {role === 'Participant' && row.match_status ? (
                    <span
                      className="participants-seg-chip"
                      data-testid="participant-match-status"
                      data-matched={row.matched ? 'true' : 'false'}
                    >
                      {row.match_status}
                    </span>
                  ) : null}
                  {(row.segment_chips || []).length
                    ? (() => {
                        const chips = splitSegmentChips(row.segment_chips);
                        return (
                          <>
                            {chips.shown.map(chip => (
                              <span key={chip} className="participants-seg-chip">
                                {chip}
                              </span>
                            ))}
                            {chips.derived.length ? (
                              <details className="participants-seg-more">
                                <summary>More</summary>
                                {chips.derived.map(chip => (
                                  <span key={chip} className="participants-seg-chip">
                                    {chip}
                                  </span>
                                ))}
                              </details>
                            ) : null}
                          </>
                        );
                      })()
                    : row.segments_label || 'Add segments'}
                </div>
                <div
                  className="participants-col-status"
                  data-unconfirmed={unconfirmed ? 'true' : 'false'}
                >
                  {status}
                </div>
              </div>
            );
          })}
        </div>

        {canEdit && selected.size > 0 ? (
          <div className="participants-bulk" aria-label="Bulk speaker actions">
            <span>{selected.size} selected</span>
            <div className="participants-bulk-actions">
              <Button
                type="button"
                onClick={() => {
                  setHandOpen(true);
                  setSheetOpen(false);
                  setChatOpen(false);
                  setFixOpen(false);
                }}
              >
                Segments S
              </Button>
              <Button type="button" onClick={confirmSelected} disabled={busy}>
                Confirm
              </Button>
              <Button type="button" onClick={mergeSelected} disabled={busy || selected.size < 2}>
                Merge M
              </Button>
              <Button
                type="button"
                data-accent="true"
                onClick={() => {
                  setFixOpen(true);
                }}
              >
                Fix names with AI…
              </Button>
            </div>
          </div>
        ) : canEdit ? (
          <div className="participants-actions">
            <Button type="button" className="participants-chip" onClick={() => setFixOpen(true)}>
              Fix names or roles
            </Button>
            <Button
              type="button"
              className="participants-chip"
              onClick={() => {
                setChatOpen(true);
                setFixOpen(false);
                setSheetOpen(false);
                setHandOpen(false);
              }}
            >
              Accept segments from chat
            </Button>
          </div>
        ) : null}
      </div>

      {sheetOpen ? (
        <aside className="participants-fix-panel" aria-label="Segments from sheet">
          <div className="participants-fix-head">
            <h3 className="participants-fix-title">Segments from sheet</h3>
            <p className="participants-kicker">
              Upload a 2-column sheet: speaker name and the segment value. The header of the value
              column becomes the segment label.
            </p>
            <Input
              ref={fileRef}
              type="file"
              accept=".csv,.tsv,.xlsx,.xlsm,text/csv"
              aria-label="Segment sheet file"
              onChange={event => {
                const file = event.target.files?.[0];
                if (file) uploadSheet(file);
              }}
            />
            <Button
              type="button"
              className="participants-chip"
              disabled={busy}
              onClick={() => fileRef.current?.click()}
            >
              {busy ? 'Uploading…' : 'Choose sheet'}
            </Button>
          </div>
          <div className="participants-fix-foot">
            <Button type="button" className="participants-chip" onClick={() => setSheetOpen(false)}>
              Back
            </Button>
          </div>
        </aside>
      ) : null}

      {handOpen ? (
        <aside className="participants-fix-panel" aria-label="Add segments by hand">
          <div className="participants-fix-head">
            <h3 className="participants-fix-title">Add segments by hand</h3>
            <p className="participants-kicker">
              {selectedRows.length} selected · set one labelled segment for all of them
            </p>
            <label className="participants-filter">
              <span className="participants-head-muted">Segment label</span>
              <Input
                aria-label="Hand segment label"
                value={handLabel}
                onChange={event => setHandLabel(event.target.value)}
                placeholder="e.g. Intent"
              />
            </label>
            <label className="participants-filter">
              <span className="participants-head-muted">Value</span>
              <Input
                aria-label="Hand segment value"
                value={handValue}
                onChange={event => setHandValue(event.target.value)}
                placeholder="e.g. High"
              />
            </label>
          </div>
          <div className="participants-fix-foot">
            <Button type="button" className="participants-chip" onClick={() => setHandOpen(false)}>
              Back
            </Button>
            <Button
              type="button"
              className="participants-fix-apply"
              disabled={busy || !handLabel.trim() || !handValue.trim()}
              onClick={saveHandSegments}
            >
              Save segments
            </Button>
          </div>
        </aside>
      ) : null}

      {chatOpen ? (
        <aside className="participants-fix-panel" aria-label="Accept segments from chat">
          <div className="participants-fix-head">
            <h3 className="participants-fix-title">Accept segments from chat</h3>
            <Textarea
              className="participants-fix-input"
              aria-label="Chat answer with segment suggestions"
              value={chatAnswer}
              onChange={event => setChatAnswer(event.target.value)}
              placeholder={'Suggested segments:\n- Priya → Intent: High'}
            />
            <p className="participants-kicker">
              {previewLabel ||
                'Paste a chat answer that suggests segments, then preview before applying'}
            </p>
            <Button
              type="button"
              className="participants-chip"
              disabled={busy || !chatAnswer.trim()}
              onClick={previewChatSuggestions}
            >
              {busy ? 'Working…' : 'Preview suggestions'}
            </Button>
          </div>
          <div className="participants-fix-body">
            {chatSuggestions.map(row => (
              <label key={row.match} className="participants-fix-change">
                <Checkbox
                  checked={row.selected !== false}
                  onCheckedChange={() => {
                    setChatSuggestions(current =>
                      current.map(item =>
                        item.match === row.match
                          ? { ...item, selected: !(item.selected !== false) }
                          : item
                      )
                    );
                  }}
                />
                <span className="participants-fix-from">{row.match}</span>
                <span className="participants-fix-to">
                  →{' '}
                  {Object.entries(row.segments || {})
                    .map(([k, v]) => `${k}: ${v}`)
                    .join(' · ')}
                </span>
              </label>
            ))}
          </div>
          <div className="participants-fix-foot">
            <Button type="button" className="participants-chip" onClick={() => setChatOpen(false)}>
              Back
            </Button>
            <Button
              type="button"
              className="participants-fix-apply"
              disabled={busy || chatSuggestions.filter(s => s.selected !== false).length === 0}
              onClick={applyChatSuggestions}
            >
              Apply {chatSuggestions.filter(s => s.selected !== false).length} suggestion
              {chatSuggestions.filter(s => s.selected !== false).length === 1 ? '' : 's'}
            </Button>
          </div>
        </aside>
      ) : null}

      {fixOpen ? (
        <aside className="participants-fix-panel" aria-label="Fix names or roles">
          <div className="participants-fix-head">
            <h3 className="participants-fix-title">Fix names or roles</h3>
            <Textarea
              className="participants-fix-input"
              aria-label="Fix names instruction"
              value={instruction}
              placeholder={FIX_NAMES_PLACEHOLDER}
              onChange={event => setInstruction(event.target.value)}
            />
            <p className="participants-kicker">
              {applySummary ||
                previewLabel ||
                'Preview · write an instruction, then preview — nothing is written until you apply'}
            </p>
            {mappingReason ? (
              <p className="participants-fix-reason" role="status" data-mapping-reason="true">
                {mappingReason}
              </p>
            ) : null}
            {mergeOffer && (mergeOffer.person_ids?.length || 0) >= 2 ? (
              <Button
                type="button"
                className="participants-chip"
                disabled={busy}
                onClick={mergeDuplicatesOffer}
              >
                {mergeOffer.label || `Merge duplicates · ${mergeOffer.count}`}
              </Button>
            ) : null}
            <Button
              type="button"
              className="participants-chip"
              disabled={busy || !instruction.trim()}
              onClick={runPreview}
            >
              {busy ? 'Working…' : 'Preview changes'}
            </Button>
          </div>
          <div className="participants-fix-body">
            {visibleFiles.map(([filename, fileChanges]) => (
              <div key={filename}>
                <div className="participants-fix-file">{filename}</div>
                {fileChanges.map(change => (
                  <label
                    key={change.id}
                    className="participants-fix-change"
                    data-already-set={change.already_set ? 'true' : 'false'}
                  >
                    <Checkbox
                      checked={change.already_set ? false : change.selected !== false}
                      disabled={Boolean(change.already_set)}
                      onCheckedChange={() => {
                        if (change.already_set) return;
                        setChanges(current =>
                          current.map(row =>
                            row.id === change.id
                              ? { ...row, selected: !(row.selected !== false) }
                              : row
                          )
                        );
                      }}
                    />
                    <span className="participants-fix-from">{change.from_name}</span>
                    {change.already_set ? (
                      <span className="participants-fix-already">Already set</span>
                    ) : (
                      <span className="participants-fix-to">
                        → {change.to_name}
                        {change.to_role_label ? ` · ${change.to_role_label}` : ''}
                      </span>
                    )}
                  </label>
                ))}
              </div>
            ))}
            {!previewExpanded && hiddenFileCount > 0 ? (
              <Button
                type="button"
                className="participants-chip participants-fix-more"
                onClick={() => setPreviewExpanded(true)}
              >
                + {hiddenFileCount} more files
              </Button>
            ) : null}
            {previewExpanded && byFile.length > FIX_PREVIEW_VISIBLE ? (
              <Button
                type="button"
                className="participants-chip participants-fix-more"
                onClick={() => setPreviewExpanded(false)}
              >
                Show fewer files
              </Button>
            ) : null}
          </div>
          <div className="participants-fix-foot">
            <Button
              type="button"
              className="participants-chip"
              onClick={() => {
                setFixOpen(false);
                setApplySummary('');
              }}
            >
              Back
            </Button>
            <Button
              type="button"
              className="participants-fix-apply"
              disabled={busy || tickCount === 0}
              onClick={applySelected}
            >
              Apply {tickCount} change{tickCount === 1 ? '' : 's'}
            </Button>
          </div>
        </aside>
      ) : null}
    </div>
  );
}
