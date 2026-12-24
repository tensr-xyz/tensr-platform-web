'use client';

import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { ChoiceSelect } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { flowJson } from '@/lib/flow-api';
import { guideMarkdownFromSections } from '@/components/flow/interview-summary-panel';
import './interview-grids-screen.css';
import './interview-grids-extras.css';
import './interview-grids-c14.css';
import { Loader } from '@/components/molecules/loading';

export type GridListItem = {
  id: string;
  title?: string;
  column_count?: number;
  row_count?: number;
  updated_at?: string;
};

export type GridBreakdown = { label: string; count: number; percent: number };

export type GridCellView = {
  column_id: string;
  type?: string;
  display?: string;
  skipped?: boolean;
  n?: number;
  x?: number;
  y?: number;
  survey_display?: string;
  breakdown?: GridBreakdown[];
  state?: string;
  checked?: boolean;
};

export type GridRowView = {
  id: string;
  kind?: string;
  label?: string;
  people_count?: number;
  cells?: GridCellView[];
  people?: { id: string; label: string }[];
  row_state?: string;
  banner?: string;
};

export type GridColumn = {
  id: string;
  title?: string;
  type?: string;
  one_label_only?: boolean;
  labels?: { label?: string; criteria?: string }[];
  skip_overview?: boolean;
  section_filter?: string;
  scope_label?: string;
  section_number?: number;
  section_title?: string;
  prompt?: string;
  width?: number;
  survey_question?: { id?: string; label?: string } | null;
  survey_figures?: Record<string, number>;
};

export type GridView = {
  id?: string;
  title?: string;
  columns?: GridColumn[];
  rows?: GridRowView[];
  filtered_count?: number;
  guide_columns?: {
    suggested_count?: number;
    word_for_word_count?: number;
  };
  display?: Record<string, boolean>;
  filter?: { column_id?: string; value?: string } | null;
  sort?: { column_id?: string; desc?: boolean } | null;
  unfinished_count?: number;
  unfinished_ready?: boolean;
  sig_tested?: boolean;
  footnote?: string;
};

export type CellEvidence = {
  claim?: string;
  summary?: string;
  display?: string;
  x?: number;
  y?: number;
  survey_display?: string;
  survey_note?: string;
  row_label?: string;
  column_title?: string;
  sig_tested?: boolean;
  passages?: {
    id?: string;
    person_id?: string;
    person_label?: string;
    text?: string;
    start?: string;
    end?: string;
  }[];
};

export type RowPanel = {
  participant_id?: string;
  label?: string;
  title?: string;
  footnote?: string;
  questions?: {
    column_id: string;
    title?: string;
    display?: string;
    state?: string;
    checked?: boolean;
  }[];
};

/** M3 cell-state label shown in the grid (matches API display strings). */
export function cellStateLabel(state: string | undefined): string {
  switch ((state || '').toLowerCase()) {
    case 'failed':
      return 'Failed · Retry';
    case 'no_data':
      return 'No data for this filter';
    case 'undetermined':
      return 'Undetermined';
    case 'no_label':
      return 'No label';
    case 'skipped':
      return 'Skipped';
    case 'not_computed':
      return 'Not computed · Compute grid';
    case 'removed':
      return 'Removed participant';
    default:
      return '';
  }
}

export function isWarnCellState(state: string | undefined): boolean {
  const s = (state || '').toLowerCase();
  return s === 'failed' || s === 'removed' || s === 'not_computed';
}

export type CellPanel = {
  row_id?: string;
  row_label?: string;
  column_id?: string;
  column_title?: string;
  type?: string;
  n?: number;
  groups?: {
    label: string;
    count: number;
    percent: number;
    people?: { id: string; label: string }[];
    criteria?: string;
  }[];
  criteria_hint?: string;
};

export type GridChatPending = {
  id?: string;
  action?: string;
  summary?: string;
  title?: string;
  detail?: string;
  confirm_label?: string;
};

export type GridChatMessage = {
  id?: string;
  role?: string;
  content?: string;
  kind?: string;
  pending_action?: GridChatPending;
  scope_label?: string;
  citations?: {
    people_count?: number;
    column_title?: string;
    row_label?: string;
    passage_id?: string;
    section_id?: string;
    section_number?: number;
    text?: string;
  }[];
};

export type GridChatResponse = {
  kind?: string;
  reply?: string;
  pending_action?: GridChatPending | null;
  history?: GridChatMessage[];
  view?: GridView;
  citations?: GridChatMessage['citations'];
  scope_label?: string;
  applied?: boolean;
};

const BAR_COLORS = ['#2F8A6B', '#7FB8A2', '#C9C9C2', '#A8C5B8', '#8A8A82'];

export function peopleCountLabel(count: number | undefined): string {
  const n = Number(count ?? 0);
  return n === 1 ? '1 person' : `${n} people`;
}

const UUID_LABEL = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function readableGridLabel(candidates: Array<string | undefined>, personId = ''): string {
  for (const candidate of candidates) {
    const text = (candidate || '').trim();
    if (!text) continue;
    const folded = text.toLowerCase();
    if (
      folded === 'pick a respondent →' ||
      folded === 'pick a respondent ->' ||
      folded === 'segments set by hand' ||
      folded === 'not counted' ||
      (folded.startsWith('r') && folded.includes(' — matched'))
    ) {
      continue;
    }
    if (UUID_LABEL.test(text) || text === personId) continue;
    return text;
  }
  return 'Participant';
}

export function gridSegmentEntries(
  segments: Record<string, string> | undefined
): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  for (const [segment, value] of Object.entries(segments || {})) {
    const key = segment.trim();
    const shown = String(value || '').trim();
    if (!key || !shown) continue;
    const folded = key.toLowerCase();
    if (
      folded.includes('weight') ||
      folded.includes('respondent id') ||
      folded.includes('respondent_id') ||
      folded.includes('resp_id') ||
      folded.includes('email')
    ) {
      continue;
    }
    if (UUID_LABEL.test(shown) || UUID_LABEL.test(key)) continue;
    out.push([key, shown]);
  }
  return out;
}

export function columnTypeLabel(column: GridColumn): string {
  const type = column.type || 'synthesis';
  const sectionBit =
    column.scope_label || (column.section_filter ? `section ${column.section_filter} only` : '');
  if (type === 'category') {
    const count = (column.labels || []).length;
    const one = column.one_label_only ? 'one label' : 'multi';
    const base = `Category · ${one}${count ? ` · ${count} labels with criteria` : ''}`;
    return sectionBit ? `${base} · ${sectionBit}` : base;
  }
  if (type === 'yes_no') return sectionBit ? `Yes / No · ${sectionBit}` : 'Yes / No';
  if (type === 'number') return sectionBit ? `Number · ${sectionBit}` : 'Number';
  if (type === 'quotes_only') {
    return sectionBit ? `Quotes only · ${sectionBit}` : 'Quotes only';
  }
  // C14 / I10: Summary is the user-facing name for synthesis columns.
  return sectionBit ? `Summary · ${sectionBit}` : 'Summary';
}

export const C14_COLUMN_TYPES = [
  { value: 'synthesis', label: 'Summary' },
  { value: 'yes_no', label: 'Yes / No' },
  { value: 'number', label: 'Number' },
  { value: 'category', label: 'Category' },
] as const;

export function cellShowsSurveyBeside(cell: GridCellView | undefined): string {
  return (cell?.survey_display || '').trim();
}

/** True when every passage citation stays inside the declared section scope. */
export function citationsStayInSection(
  citations: GridChatMessage['citations'] | undefined,
  sectionId: string | undefined
): boolean {
  if (!sectionId) return true;
  const rows = citations || [];
  const passageRows = rows.filter(row => row.passage_id || row.section_id);
  if (!passageRows.length) return false;
  return passageRows.every(row => row.section_id === sectionId);
}

export function overviewPercentsMatchPanel(
  breakdown: GridBreakdown[] | undefined,
  panel: CellPanel | null
): boolean {
  if (!breakdown || !panel?.groups) return false;
  const left = Object.fromEntries(
    breakdown.filter(b => b.count).map(b => [b.label, `${b.count}:${b.percent}`])
  );
  const right = Object.fromEntries(
    panel.groups.filter(g => g.count).map(g => [g.label, `${g.count}:${g.percent}`])
  );
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  for (const key of keys) {
    if (left[key] !== right[key]) return false;
  }
  return true;
}

type Props = {
  projectId: string;
  guideText?: string;
  canEdit?: boolean;
};

export function InterviewGridsScreen({ projectId, guideText = '', canEdit = true }: Props) {
  const [grids, setGrids] = useState<GridListItem[] | null>(null);
  const [gridId, setGridId] = useState('');
  const [view, setView] = useState<GridView | null>(null);
  const [panel, setPanel] = useState<CellPanel | null>(null);
  const [selected, setSelected] = useState<{ rowId: string; columnId: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showDisplay, setShowDisplay] = useState(false);
  const [creating, setCreating] = useState(false);
  const [chatHistory, setChatHistory] = useState<GridChatMessage[]>([]);
  const [pendingAction, setPendingAction] = useState<GridChatPending | null>(null);
  const [chatDraft, setChatDraft] = useState('');
  const [chatBusy, setChatBusy] = useState(false);
  const [rowPanel, setRowPanel] = useState<RowPanel | null>(null);
  const [columnMenu, setColumnMenu] = useState<string | null>(null);
  const [labelPaste, setLabelPaste] = useState('');
  const [busyExtras, setBusyExtras] = useState(false);
  const [sideTab, setSideTab] = useState<'evidence' | 'chat'>('evidence');
  const [evidence, setEvidence] = useState<CellEvidence | null>(null);
  const [addColumnOpen, setAddColumnOpen] = useState(false);
  const [addTitle, setAddTitle] = useState('');
  const [addType, setAddType] = useState<string>('yes_no');
  const [addSurveyLabel, setAddSurveyLabel] = useState('');
  const [surveyMapDraft, setSurveyMapDraft] = useState('');

  const loadList = () => {
    void flowJson<{ grids?: GridListItem[] }>(`/api/projects/${projectId}/interview-grids`)
      .then(page => {
        const rows = page.grids || [];
        setGrids(rows);
        setGridId(current => (rows.some(row => row.id === current) ? current : rows[0]?.id || ''));
      })
      .catch(err => {
        setGrids([]);
        setError(err instanceof Error ? err.message : 'Could not load grids');
      });
  };

  useEffect(() => {
    loadList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  useEffect(() => {
    if (!gridId) {
      setView(null);
      setPanel(null);
      setChatHistory([]);
      setPendingAction(null);
      return;
    }
    void flowJson<{ view?: GridView }>(`/api/projects/${projectId}/interview-grids/${gridId}`)
      .then(page => {
        setView(page.view || null);
        setSelected(null);
        setPanel(null);
        setEvidence(null);
      })
      .catch(err => {
        setError(err instanceof Error ? err.message : 'Could not load grid');
      });
    void flowJson<{ history?: GridChatMessage[]; pending_action?: GridChatPending | null }>(
      `/api/projects/${projectId}/interview-grids/${gridId}/chat`
    )
      .then(page => {
        setChatHistory(page.history || []);
        setPendingAction(page.pending_action || null);
      })
      .catch(() => {
        setChatHistory([]);
        setPendingAction(null);
      });
  }, [projectId, gridId]);

  const applyChatResult = (page: GridChatResponse) => {
    if (page.history) setChatHistory(page.history);
    setPendingAction(page.pending_action || null);
    if (page.view) setView(page.view);
  };

  const sendChat = async (message: string) => {
    if (!gridId || !message.trim() || chatBusy) return;
    setChatBusy(true);
    setError(null);
    try {
      const page = await flowJson<GridChatResponse>(
        `/api/projects/${projectId}/interview-grids/${gridId}/chat`,
        { method: 'POST', body: JSON.stringify({ message: message.trim() }) }
      );
      applyChatResult(page);
      setChatDraft('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send chat');
    } finally {
      setChatBusy(false);
    }
  };

  const confirmChat = async (confirm: boolean) => {
    if (!gridId || chatBusy) return;
    setChatBusy(true);
    setError(null);
    try {
      const page = await flowJson<GridChatResponse>(
        `/api/projects/${projectId}/interview-grids/${gridId}/chat/confirm`,
        { method: 'POST', body: JSON.stringify({ confirm }) }
      );
      applyChatResult(page);
      if (confirm) loadList();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not confirm');
    } finally {
      setChatBusy(false);
    }
  };

  const openCell = (rowId: string, columnId: string) => {
    setSelected({ rowId, columnId });
    setSideTab('evidence');
    void flowJson<{ panel?: CellPanel }>(
      `/api/projects/${projectId}/interview-grids/${gridId}/cell-panel`,
      { method: 'POST', body: JSON.stringify({ row_id: rowId, column_id: columnId }) }
    )
      .then(page => setPanel(page.panel || null))
      .catch(err => setError(err instanceof Error ? err.message : 'Could not open cell'));
    void flowJson<{ evidence?: CellEvidence }>(
      `/api/projects/${projectId}/interview-grids/${gridId}/cell-evidence`,
      { method: 'POST', body: JSON.stringify({ row_id: rowId, column_id: columnId }) }
    )
      .then(page => setEvidence(page.evidence || null))
      .catch(err => setError(err instanceof Error ? err.message : 'Could not open evidence'));
  };

  const addColumn = async () => {
    if (!gridId || !view || !addTitle.trim() || busyExtras) return;
    setBusyExtras(true);
    setError(null);
    try {
      const columns = [
        ...(view.columns || []),
        {
          title: addTitle.trim(),
          type: addType,
          ...(addSurveyLabel.trim()
            ? {
                survey_question: {
                  id: addSurveyLabel.trim(),
                  label: addSurveyLabel.trim(),
                },
              }
            : {}),
        },
      ];
      const page = await flowJson<{ view?: GridView }>(
        `/api/projects/${projectId}/interview-grids/${gridId}`,
        { method: 'PATCH', body: JSON.stringify({ columns }) }
      );
      if (page.view) setView(page.view);
      setAddColumnOpen(false);
      setAddTitle('');
      setAddSurveyLabel('');
      setAddType('yes_no');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add column');
    } finally {
      setBusyExtras(false);
    }
  };

  const mapSurveyOnColumn = async (columnId: string) => {
    if (!gridId || !view || busyExtras) return;
    const label = surveyMapDraft.trim();
    setBusyExtras(true);
    setError(null);
    try {
      const columns = (view.columns || []).map(column =>
        column.id === columnId
          ? {
              ...column,
              survey_question: label ? { id: label, label } : null,
            }
          : column
      );
      const page = await flowJson<{ view?: GridView }>(
        `/api/projects/${projectId}/interview-grids/${gridId}`,
        { method: 'PATCH', body: JSON.stringify({ columns }) }
      );
      if (page.view) setView(page.view);
      setColumnMenu(null);
      setSurveyMapDraft('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not map survey question');
    } finally {
      setBusyExtras(false);
    }
  };

  const createGrid = async () => {
    setCreating(true);
    setError(null);
    try {
      type InterviewListRow = {
        id: string;
        filename?: string;
        display_label?: string;
        speakers?: Array<{
          name?: string;
          role?: string;
          survey_label?: string;
          segments?: Record<string, string>;
        }>;
      };
      let interviews: InterviewListRow[] = [];
      try {
        const listed = await flowJson<{ interviews?: InterviewListRow[] }>(
          `/api/projects/${projectId}/interviews`
        );
        interviews = listed.interviews || [];
      } catch {
        interviews = [];
      }
      const participants = interviews
        .filter(row => row.id)
        .map(row => {
          const speaker = (row.speakers || []).find(
            item => (item.role || '').toLowerCase() === 'participant'
          );
          const filenameStem = (row.filename || '').replace(/\.[^.]+$/, '');
          const label = readableGridLabel(
            [speaker?.name, row.display_label, filenameStem, speaker?.survey_label],
            row.id
          );
          return {
            id: row.id,
            label,
            segments: Object.fromEntries(gridSegmentEntries(speaker?.segments)),
            filename: row.filename || '',
          };
        });
      const rows: Array<Record<string, string>> = [{ kind: 'overview', label: 'All' }];
      const seenSegments = new Set<string>();
      for (const person of participants) {
        for (const [segment, value] of gridSegmentEntries(person.segments)) {
          const key = `${segment}::${value}`;
          if (seenSegments.has(key)) continue;
          seenSegments.add(key);
          rows.push({
            kind: 'segment',
            label: value,
            segment,
            segment_value: value,
          });
        }
      }
      for (const person of participants) {
        rows.push({
          kind: 'participant',
          label: person.label,
          participant_id: person.id,
        });
      }
      let guideForGrid = guideText;
      if (!guideForGrid.trim()) {
        const discussion = await flowJson<{
          guide?: {
            sections?: {
              index?: number;
              title?: string;
              blurb?: string;
              questions?: string[];
              objectives?: string[];
            }[];
          } | null;
        }>(`/api/projects/${projectId}/discussion-guide`).catch(() => null);
        guideForGrid = guideMarkdownFromSections(discussion?.guide?.sections);
      }
      const page = await flowJson<{ grid?: GridListItem; view?: GridView }>(
        `/api/projects/${projectId}/interview-grids`,
        {
          method: 'POST',
          body: JSON.stringify({
            title: 'Untitled grid',
            guide_text: guideForGrid,
            rows,
            columns: [],
            participants,
          }),
        }
      );
      if (page.grid?.id) {
        setGridId(page.grid.id);
        setView(page.view || null);
        loadList();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create grid');
    } finally {
      setCreating(false);
    }
  };

  const patchDisplay = async (key: string, value: boolean) => {
    if (!gridId || !view) return;
    const display = { ...(view.display || {}), [key]: value };
    const page = await flowJson<{ view?: GridView }>(
      `/api/projects/${projectId}/interview-grids/${gridId}`,
      { method: 'PATCH', body: JSON.stringify({ display }) }
    );
    setView(page.view || view);
  };

  const clearFilter = async () => {
    if (!gridId) return;
    const page = await flowJson<{ view?: GridView }>(
      `/api/projects/${projectId}/interview-grids/${gridId}`,
      { method: 'PATCH', body: JSON.stringify({ filter: null }) }
    );
    setView(page.view || null);
  };

  const exportFile = async (kind: 'xlsx' | 'pptx') => {
    if (!gridId) return;
    try {
      const { downloadStartedJob } = await import('@/lib/dataset-job');
      await downloadStartedJob(
        `/api/projects/${projectId}/interview-grids/${gridId}/export.${kind}`,
        `${view?.title || 'grid'}.${kind}`,
        { method: 'POST', body: JSON.stringify({}) }
      );
    } catch {
      setError(`Could not export .${kind}`);
    }
  };

  const computeGrid = async () => {
    if (busyExtras) return;
    if (!gridId) {
      setError('Open a grid before computing.');
      return;
    }
    setBusyExtras(true);
    setError(null);
    try {
      const page = await flowJson<{ view?: GridView }>(
        `/api/projects/${projectId}/interview-grids/${gridId}/compute`,
        { method: 'POST', body: JSON.stringify({}) }
      );
      if (page.view) setView(page.view);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not compute grid');
    } finally {
      setBusyExtras(false);
    }
  };

  const openRowPanel = async (participantId: string) => {
    if (!gridId) return;
    setError(null);
    try {
      const page = await flowJson<{ panel?: RowPanel }>(
        `/api/projects/${projectId}/interview-grids/${gridId}/row-panel`,
        { method: 'POST', body: JSON.stringify({ participant_id: participantId }) }
      );
      setRowPanel(page.panel || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open row');
    }
  };

  const runColumnOp = async (op: string, columnId: string) => {
    if (!gridId || busyExtras) return;
    setBusyExtras(true);
    setColumnMenu(null);
    setError(null);
    try {
      const page = await flowJson<{ view?: GridView }>(
        `/api/projects/${projectId}/interview-grids/${gridId}/columns/op`,
        {
          method: 'POST',
          body: JSON.stringify({
            op,
            column_id: columnId,
            relative_to: columnId,
          }),
        }
      );
      if (page.view) setView(page.view);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not change column');
    } finally {
      setBusyExtras(false);
    }
  };

  const buildFromBrief = async () => {
    if (busyExtras) return;
    setBusyExtras(true);
    setError(null);
    try {
      const page = await flowJson<{ grid?: GridListItem; view?: GridView }>(
        `/api/projects/${projectId}/interview-grids/build`,
        {
          method: 'POST',
          body: JSON.stringify({
            source: 'brief',
            title: 'Grid from brief',
            brief_text: guideText,
          }),
        }
      );
      if (page.grid?.id) {
        setGridId(page.grid.id);
        setView(page.view || null);
        loadList();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not build from brief');
    } finally {
      setBusyExtras(false);
    }
  };

  const pasteColumnLabels = async (columnId: string) => {
    if (!gridId || !labelPaste.trim() || busyExtras) return;
    setBusyExtras(true);
    setError(null);
    try {
      const page = await flowJson<{ view?: GridView }>(
        `/api/projects/${projectId}/interview-grids/${gridId}/labels`,
        {
          method: 'POST',
          body: JSON.stringify({ column_id: columnId, paste_text: labelPaste }),
        }
      );
      if (page.view) setView(page.view);
      setLabelPaste('');
      setColumnMenu(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not paste labels');
    } finally {
      setBusyExtras(false);
    }
  };

  const suggestColumnLabels = async (columnId: string) => {
    if (!gridId || busyExtras) return;
    setBusyExtras(true);
    setError(null);
    try {
      const page = await flowJson<{ view?: GridView }>(
        `/api/projects/${projectId}/interview-grids/${gridId}/labels`,
        {
          method: 'POST',
          body: JSON.stringify({ column_id: columnId, suggest: true }),
        }
      );
      if (page.view) setView(page.view);
      setColumnMenu(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not suggest labels');
    } finally {
      setBusyExtras(false);
    }
  };

  const guideHint = useMemo(() => {
    const suggested = view?.guide_columns?.suggested_count ?? 0;
    const exact = view?.guide_columns?.word_for_word_count ?? 0;
    if (!suggested && !exact) return 'from guide';
    return `from guide: ${suggested} suggested, ${exact} word for word`;
  }, [view]);

  const selectedBreakdown = useMemo(() => {
    if (!selected || !view) return undefined;
    const row = (view.rows || []).find(r => r.id === selected.rowId);
    const cell = (row?.cells || []).find(c => c.column_id === selected.columnId);
    return cell?.breakdown;
  }, [selected, view]);

  const percentsMatch = overviewPercentsMatchPanel(selectedBreakdown, panel);

  if (grids === null) {
    return (
      <section className="interview-grids" data-testid="interview-grids">
        <Loader centered size="sm" message="Loading grids" />
      </section>
    );
  }

  if (!grids.length && !view) {
    return (
      <section className="interview-grids" data-testid="interview-grids">
        <div className="interview-grids-empty">
          <p>No grids yet. Build one from the discussion guide or add columns by hand.</p>
          {canEdit ? (
            <Button
              type="button"
              className="interview-grids-chip-accent interview-grids-chip"
              onClick={() => void createGrid()}
              disabled={creating}
            >
              {creating ? 'Creating…' : 'New grid'}
            </Button>
          ) : null}
          {error ? <p>{error}</p> : null}
        </div>
      </section>
    );
  }

  return (
    <section className="interview-grids" data-testid="interview-grids">
      <div className="interview-grids-shell">
        <div className="interview-grids-main">
          <div className="interview-grids-toolbar interview-grids-toolbar-wrap">
            <span className="interview-grids-crumb">Grids /</span>
            <span data-testid="interview-grids-picker">
              <ChoiceSelect
                className="interview-grids-title"
                aria-label="Grid"
                value={gridId}
                onValueChange={setGridId}
                options={grids.map(grid => ({
                  value: grid.id,
                  label: grid.title || 'Untitled grid',
                }))}
                noun="grid"
              />
            </span>
            {canEdit ? (
              <Button
                type="button"
                className="interview-grids-chip"
                onClick={() => void createGrid()}
              >
                New
              </Button>
            ) : null}
            <div className="interview-grids-spacer" />
            <div className="interview-grids-tools">
              {view?.sort?.column_id ? (
                <span className="interview-grids-chip">
                  Sort: {view.sort.column_id} {view.sort.desc === false ? '↑' : '↓'}
                </span>
              ) : null}
              {view?.filter?.column_id ? (
                <Button
                  type="button"
                  className="interview-grids-chip"
                  onClick={() => void clearFilter()}
                >
                  Filter: {view.filter.column_id} = {view.filter.value} ×
                </Button>
              ) : null}
              <Button
                type="button"
                className="interview-grids-chip"
                data-active={showDisplay}
                onClick={() => setShowDisplay(open => !open)}
              >
                Display
              </Button>
              {canEdit ? (
                <Button
                  type="button"
                  className="interview-grids-chip interview-grids-chip-accent"
                  data-testid="interview-grids-compute"
                  disabled={busyExtras}
                  onClick={() => void computeGrid()}
                >
                  {busyExtras ? 'Computing…' : 'Compute grid'}
                </Button>
              ) : null}
              {canEdit ? (
                <Button
                  type="button"
                  className="interview-grids-chip"
                  data-testid="interview-grids-build-brief"
                  disabled={busyExtras}
                  onClick={() => void buildFromBrief()}
                >
                  From brief
                </Button>
              ) : null}
              <Button
                type="button"
                className="interview-grids-chip"
                onClick={() => void exportFile('xlsx')}
              >
                Copy Excel
              </Button>
              <Button
                type="button"
                className="interview-grids-chip"
                onClick={() => void exportFile('pptx')}
              >
                Copy slides
              </Button>
            </div>
            {typeof view?.unfinished_count === 'number' && view.unfinished_count > 0 ? (
              <div className="interview-grids-unfinished" data-testid="interview-grids-unfinished">
                {view.unfinished_count} unfinished cell
                {view.unfinished_count === 1 ? '' : 's'} — chat won&apos;t answer until computed
              </div>
            ) : null}
            {showDisplay && view ? (
              <div className="interview-grids-display" data-testid="interview-grids-display">
                {(
                  [
                    ['show_overview', 'Show overview'],
                    ['show_participant_rows', 'Show participants'],
                    ['show_percentages', 'Show percentages'],
                    ['show_counts', 'Show counts'],
                    ['compact_cells', 'Compact cells'],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key}>
                    <Checkbox
                      checked={Boolean(view.display?.[key] ?? true)}
                      onCheckedChange={checked => void patchDisplay(key, checked === true)}
                      aria-label={label}
                    />
                    {label}
                  </label>
                ))}
              </div>
            ) : null}
          </div>

          {view ? (
            <>
              <div className="interview-grids-table" data-testid="interview-grids-table">
                <div className="interview-grids-row" data-kind="header">
                  <div className="interview-grids-cell interview-grids-cell-rowhead">
                    <span className="interview-grids-muted">Rows</span>
                  </div>
                  {(view.columns || []).map(column => (
                    <div
                      key={column.id}
                      className="interview-grids-cell interview-grids-cell-col"
                      data-wide={column.type === 'category' || undefined}
                      style={
                        column.width ? { minWidth: column.width, width: column.width } : undefined
                      }
                    >
                      <div className="interview-grids-value">{column.title}</div>
                      <div className="interview-grids-muted">{columnTypeLabel(column)}</div>
                      {column.scope_label ? (
                        <div
                          className="interview-grids-muted"
                          data-testid="interview-grids-column-scope"
                        >
                          {column.scope_label}
                        </div>
                      ) : null}
                      {canEdit ? (
                        <Button
                          type="button"
                          className="interview-grids-col-menu-btn"
                          data-testid={`interview-grids-col-menu-${column.id}`}
                          onClick={() =>
                            setColumnMenu(open => (open === column.id ? null : column.id))
                          }
                        >
                          ⋯ duplicate · insert left/right
                        </Button>
                      ) : null}
                      {columnMenu === column.id ? (
                        <div
                          className="interview-grids-col-menu"
                          data-testid="interview-grids-col-menu"
                        >
                          <Button
                            type="button"
                            onClick={() => void runColumnOp('duplicate', column.id)}
                          >
                            Duplicate
                          </Button>
                          <Button
                            type="button"
                            onClick={() => void runColumnOp('insert_left', column.id)}
                          >
                            Insert left
                          </Button>
                          <Button
                            type="button"
                            onClick={() => void runColumnOp('insert_right', column.id)}
                          >
                            Insert right
                          </Button>
                          {column.type === 'category' ? (
                            <>
                              <Button
                                type="button"
                                data-testid="interview-grids-suggest-labels"
                                onClick={() => void suggestColumnLabels(column.id)}
                              >
                                Suggest labels
                              </Button>
                              <Textarea
                                className="interview-grids-label-paste"
                                aria-label="Paste many labels"
                                placeholder="Paste many labels…"
                                value={labelPaste}
                                onChange={event => setLabelPaste(event.target.value)}
                                data-testid="interview-grids-label-paste"
                              />
                              <Button
                                type="button"
                                data-testid="interview-grids-paste-labels"
                                onClick={() => void pasteColumnLabels(column.id)}
                              >
                                Paste labels
                              </Button>
                            </>
                          ) : null}
                          <label className="interview-grids-muted">
                            Map to survey question
                            <Input
                              aria-label="Map to survey question"
                              placeholder={column.survey_question?.label || 'Survey question label'}
                              value={surveyMapDraft}
                              onChange={event => setSurveyMapDraft(event.target.value)}
                              data-testid="interview-grids-survey-map"
                            />
                          </label>
                          <Button
                            type="button"
                            data-testid="interview-grids-survey-map-save"
                            onClick={() => void mapSurveyOnColumn(column.id)}
                          >
                            {surveyMapDraft.trim() || column.survey_question?.label
                              ? 'Save survey map'
                              : 'Clear survey map'}
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
                {(view.rows || []).map(row => (
                  <div
                    key={row.id}
                    className="interview-grids-row"
                    data-kind={row.kind}
                    data-row-state={row.row_state || undefined}
                    data-selected={selected?.rowId === row.id || undefined}
                    data-testid={row.kind === 'overview' ? 'interview-grids-overview' : undefined}
                  >
                    <div className="interview-grids-cell interview-grids-cell-rowhead">
                      <div
                        className={
                          row.kind === 'overview'
                            ? 'interview-grids-strong'
                            : 'interview-grids-value'
                        }
                      >
                        {row.label}
                        {row.kind === 'participant' && row.people?.[0]?.id ? (
                          <>
                            {' '}
                            <Button
                              type="button"
                              className="interview-grids-open-row"
                              data-testid="interview-grids-open-row"
                              onClick={() => void openRowPanel(row.people![0].id)}
                            >
                              open row
                            </Button>
                          </>
                        ) : null}
                      </div>
                      <div className="interview-grids-muted">
                        {row.kind === 'custom' ? 'Custom row · ' : ''}
                        {peopleCountLabel(row.people_count)}
                      </div>
                    </div>
                    {row.row_state === 'removed' ? (
                      <div
                        className="interview-grids-removed-banner"
                        data-testid="interview-grids-removed"
                      >
                        {row.banner ||
                          'This participant was re-transcribed, so this row can’t compute.'}
                      </div>
                    ) : (
                      (row.cells || []).map(cell => {
                        const active =
                          selected?.rowId === row.id && selected?.columnId === cell.column_id;
                        return (
                          <Button
                            type="button"
                            key={cell.column_id}
                            className="interview-grids-cell interview-grids-cell-col"
                            data-wide={
                              (view.columns || []).find(c => c.id === cell.column_id)?.type ===
                                'category' || undefined
                            }
                            data-selected={active || undefined}
                            data-state={cell.state || undefined}
                            data-checked={cell.checked || undefined}
                            data-warn={isWarnCellState(cell.state) || undefined}
                            data-testid={
                              row.kind === 'overview' && cell.type === 'category'
                                ? 'interview-grids-overview-category'
                                : cell.state
                                  ? `interview-grids-cell-${cell.state}`
                                  : undefined
                            }
                            onClick={() => openCell(row.id, cell.column_id)}
                          >
                            {cell.type === 'category' &&
                            row.kind === 'overview' &&
                            cell.breakdown?.length ? (
                              <>
                                <div className="interview-grids-bars" aria-hidden>
                                  {cell.breakdown.map((part, index) => (
                                    <span
                                      key={part.label}
                                      className="interview-grids-bar"
                                      style={{
                                        width: `${Math.max(part.percent, 0)}%`,
                                        background: BAR_COLORS[index % BAR_COLORS.length],
                                      }}
                                    />
                                  ))}
                                </div>
                                <div className="interview-grids-muted">{cell.display}</div>
                              </>
                            ) : (
                              <>
                                <div
                                  className={
                                    isWarnCellState(cell.state)
                                      ? 'interview-grids-value interview-grids-value-warn'
                                      : cell.state && cell.state !== 'ok'
                                        ? 'interview-grids-value interview-grids-value-muted'
                                        : 'interview-grids-value'
                                  }
                                >
                                  {cell.display || cellStateLabel(cell.state) || '—'}
                                </div>
                                {cellShowsSurveyBeside(cell) ? (
                                  <div
                                    className="interview-grids-survey"
                                    data-testid="interview-grids-survey-beside"
                                  >
                                    {cell.survey_display}
                                  </div>
                                ) : null}
                              </>
                            )}
                          </Button>
                        );
                      })
                    )}
                  </div>
                ))}
              </div>

              {canEdit ? (
                <div className="interview-grids-add">
                  <Button type="button" className="interview-grids-add-btn">
                    + Row (participants, segments, AND/OR)
                  </Button>
                  <Button
                    type="button"
                    className="interview-grids-add-btn"
                    data-testid="interview-grids-add-column"
                    onClick={() => setAddColumnOpen(true)}
                  >
                    + Column · {guideHint}
                  </Button>
                </div>
              ) : null}

              {view.footnote ? (
                <p className="interview-grids-footnote" data-testid="interview-grids-footnote">
                  {view.footnote}
                </p>
              ) : null}

              {panel ? (
                <div className="interview-grids-panel" data-testid="interview-grids-cell-panel">
                  <div className="interview-grids-panel-groups">
                    <div className="interview-grids-muted">
                      Cell · {panel.row_label} × {panel.column_title}
                    </div>
                    {(panel.groups || []).map(group => (
                      <div key={group.label} className="interview-grids-panel-group">
                        <span>{group.label}</span>
                        <span>
                          {group.count}
                          {group.people?.length
                            ? ` · ${group.people.map(p => p.label).join(', ')}`
                            : ''}
                        </span>
                      </div>
                    ))}
                    {percentsMatch ? (
                      <div
                        className="interview-grids-muted"
                        data-testid="interview-grids-percents-match"
                      >
                        Overview percentages match these counts
                      </div>
                    ) : null}
                  </div>
                  <div className="interview-grids-panel-hint">
                    {panel.criteria_hint
                      ? `Label criteria · ${panel.criteria_hint}`
                      : 'Select a Category cell to see the people behind each label.'}{' '}
                    ← ↑ → ↓ to move between cells.
                  </div>
                </div>
              ) : null}

              {rowPanel ? (
                <div className="interview-grids-row-panel" data-testid="interview-grids-row-panel">
                  <div className="interview-grids-strong">{rowPanel.title}</div>
                  {(rowPanel.questions || []).map(q => (
                    <div key={q.column_id} className="interview-grids-row-panel-q">
                      <span className="interview-grids-muted">{q.title}</span>
                      <span>{q.display || '—'}</span>
                    </div>
                  ))}
                  <p className="interview-grids-muted">{rowPanel.footnote}</p>
                </div>
              ) : null}
            </>
          ) : (
            <p className="interview-grids-empty">Pick a grid.</p>
          )}
          {error ? <p className="interview-grids-empty">{error}</p> : null}
        </div>
        <aside
          className="interview-grids-side"
          aria-label="Grid evidence and chat"
          data-testid="interview-grids-chat"
        >
          <div className="interview-grids-side-tabs">
            <Button
              type="button"
              className="interview-grids-chip"
              data-active={sideTab === 'evidence' || undefined}
              data-testid="interview-grids-tab-evidence"
              onClick={() => setSideTab('evidence')}
            >
              Evidence
            </Button>
            <Button
              type="button"
              className="interview-grids-chip"
              data-active={sideTab === 'chat' || undefined}
              data-testid="interview-grids-tab-chat"
              onClick={() => setSideTab('chat')}
            >
              Ask AI
            </Button>
          </div>
          {sideTab === 'evidence' ? (
            <div className="interview-grids-evidence" data-testid="interview-grids-evidence">
              {!evidence ? (
                <p className="interview-grids-muted">
                  Click a cell to open its passages. Interview counts are never sig-tested.
                </p>
              ) : (
                <>
                  <div className="interview-grids-evidence-claim">{evidence.claim}</div>
                  <div
                    className="interview-grids-evidence-summary"
                    data-testid="interview-grids-evidence-summary"
                  >
                    {evidence.display || evidence.summary}
                  </div>
                  <div
                    className="interview-grids-evidence-note"
                    data-testid="interview-grids-evidence-survey"
                  >
                    {evidence.survey_note || evidence.survey_display}
                  </div>
                  {(evidence.passages || []).map(passage => (
                    <div
                      key={passage.id || `${passage.person_id}-${passage.text?.slice(0, 12)}`}
                      className="interview-grids-evidence-passage"
                      data-testid="interview-grids-evidence-passage"
                    >
                      <div className="interview-grids-evidence-passage-meta">
                        {passage.person_label || passage.person_id}
                        {passage.start ? ` · ${passage.start}` : ''}
                        {passage.end ? `–${passage.end}` : ''}
                      </div>
                      <div>{passage.text}</div>
                    </div>
                  ))}
                  {!evidence.passages?.length ? (
                    <p className="interview-grids-muted">No passages linked to this cell yet.</p>
                  ) : null}
                </>
              )}
            </div>
          ) : (
            <>
              <div className="interview-grids-side-head">
                <span>Ask AI about this grid</span>
                <span className="interview-grids-muted">History · {chatHistory.length}</span>
              </div>
              <div className="interview-grids-side-body" data-testid="interview-grids-chat-history">
                {!chatHistory.length ? (
                  <p className="interview-grids-muted">
                    Ask across columns with citations, or describe a change. Counts in answers match
                    the overview row.
                  </p>
                ) : (
                  chatHistory.map(msg => (
                    <div
                      key={msg.id || `${msg.role}-${msg.content?.slice(0, 24)}`}
                      className={
                        msg.role === 'user'
                          ? 'interview-grids-chat-user'
                          : 'interview-grids-chat-assistant'
                      }
                      data-role={msg.role}
                    >
                      {msg.scope_label ? (
                        <div
                          className="interview-grids-chat-scope"
                          data-testid="interview-grids-chat-scope"
                        >
                          {msg.scope_label}
                        </div>
                      ) : null}
                      {msg.content}
                    </div>
                  ))
                )}
                {canEdit && pendingAction ? (
                  <div
                    className="interview-grids-chat-propose"
                    data-testid="interview-grids-chat-propose"
                  >
                    <div className="interview-grids-muted">{pendingAction.summary}</div>
                    <div className="interview-grids-chat-propose-title">{pendingAction.title}</div>
                    <div className="interview-grids-muted">{pendingAction.detail}</div>
                    <div className="interview-grids-chat-propose-actions">
                      <Button
                        type="button"
                        className="interview-grids-chat-confirm"
                        data-testid="interview-grids-chat-confirm"
                        disabled={chatBusy}
                        onClick={() => void confirmChat(true)}
                      >
                        {pendingAction.confirm_label || 'Confirm'}
                      </Button>
                      <Button
                        type="button"
                        className="interview-grids-chip"
                        data-testid="interview-grids-chat-cancel"
                        disabled={chatBusy}
                        onClick={() => void confirmChat(false)}
                      >
                        Edit first
                      </Button>
                    </div>
                  </div>
                ) : null}
                <p className="interview-grids-muted">Counts in answers match the overview row.</p>
              </div>
              <form
                className="interview-grids-chat-compose"
                onSubmit={event => {
                  event.preventDefault();
                  void sendChat(chatDraft);
                }}
              >
                <Input
                  className="interview-grids-chat-input"
                  aria-label="Ask about this grid"
                  placeholder="Ask, or describe a change…"
                  value={chatDraft}
                  disabled={chatBusy || !gridId}
                  onChange={event => setChatDraft(event.target.value)}
                  data-testid="interview-grids-chat-input"
                />
                <Button
                  type="submit"
                  className="interview-grids-chip"
                  disabled={chatBusy || !chatDraft.trim()}
                  data-testid="interview-grids-chat-send"
                >
                  Send
                </Button>
              </form>
            </>
          )}
        </aside>
      </div>

      {addColumnOpen ? (
        <div className="interview-grids-add-dialog-backdrop" role="presentation">
          <div
            className="interview-grids-add-dialog"
            role="dialog"
            aria-label="Add a column"
            data-testid="interview-grids-add-column-dialog"
          >
            <h2>Add a column</h2>
            <p className="interview-grids-muted">
              Asked of every interview. Answers keep a link to the passage. Map a survey question to
              show the survey figure beside the count.
            </p>
            <label>
              Question
              <Input
                aria-label="Column question"
                value={addTitle}
                onChange={event => setAddTitle(event.target.value)}
                data-testid="interview-grids-add-column-title"
              />
            </label>
            <div>
              <div className="interview-grids-muted">
                Answer type · decides how the column counts
              </div>
              <div className="interview-grids-add-dialog-types">
                {C14_COLUMN_TYPES.map(option => (
                  <Button
                    key={option.value}
                    type="button"
                    className="interview-grids-chip"
                    data-active={addType === option.value || undefined}
                    data-testid={`interview-grids-add-type-${option.value}`}
                    onClick={() => setAddType(option.value)}
                  >
                    {option.label}
                  </Button>
                ))}
              </div>
            </div>
            <label>
              Map to survey question
              <Input
                aria-label="Map to survey question"
                placeholder="Leave blank for no survey question"
                value={addSurveyLabel}
                onChange={event => setAddSurveyLabel(event.target.value)}
                data-testid="interview-grids-add-column-survey"
              />
            </label>
            <p className="interview-grids-muted">
              The summary row shows the interview average next to the survey average for the same
              people and segment.
            </p>
            <div className="interview-grids-add-dialog-actions">
              <Button
                type="button"
                className="interview-grids-chip"
                onClick={() => setAddColumnOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                className="interview-grids-chip-accent interview-grids-chip"
                data-testid="interview-grids-add-column-save"
                disabled={!addTitle.trim() || busyExtras}
                onClick={() => void addColumn()}
              >
                Add column
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
