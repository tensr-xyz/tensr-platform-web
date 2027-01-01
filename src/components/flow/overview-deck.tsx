'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/rest';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ChoiceSelect } from '@/components/ui/select';
import { valueLabel, type ColumnValues } from '@/components/flow/filters-panel-logic';
import { flowJson } from '@/lib/flow-api';
import { fetchDatasetMetadata, useOptionalQueryClient } from '@/hooks/api/use-project-data';
import { columnKind } from '@/lib/column-kind';
import { setWaveSwapInProgress } from '@/lib/wave-swap-live';
import { isInternalColumn } from '@/lib/flow-columns';
import type { OverviewBuildOutcome, OverviewDeckProgress } from '@/lib/office-deck-job';
import {
  answerBandsNote,
  brokenVariableRows,
  matchWave,
  pickableNextColumns,
  waveRefreshPlan,
  type WaveColumn,
  type WaveDifference,
  type WaveRefreshPlan,
} from '@/lib/wave-match';
import {
  formatMoverChange,
  formatMoverDetail,
  moverKey,
  moverTitle,
  type WaveMover,
} from '@/lib/wave-movers';
import { waveRerunSidebarCopy, waveReviewFooter } from '@/lib/wave-refresh-reruns';
import { ACCEPTED_UPLOAD_ACCEPT } from '@/lib/accepted-upload-types';
import './overview-deck-profile-themes.css';
import './wave-refresh-reruns.css';

export type { OverviewBuildOutcome, OverviewDeckProgress };

const PROFILE_THEME_CAP = 3;

export type ProfileThemeOption = { theme: string; questionCount: number };

/** Keep at most three unique theme labels for the profile slide (Paper 8a). */
export function normaliseProfileThemes(raw: unknown): string[] {
  const items = Array.isArray(raw)
    ? raw.map(item => String(item || '').trim())
    : typeof raw === 'string'
      ? raw.split(',').map(part => part.trim())
      : [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const label of items) {
    if (!label) continue;
    const key = label.toLowerCase();
    if (key === 'other' || key === 'media' || seen.has(key)) continue;
    seen.add(key);
    out.push(label);
    if (out.length >= PROFILE_THEME_CAP) break;
  }
  return out;
}

export type OverviewSlide = {
  id: string;
  title: string;
  note: string;
  lowBase?: boolean;
  lowBaseNote?: string;
  /** When set, the slide stays visible but greyed (Paper 8a). */
  unsupported?: boolean;
  reason?: string;
};

export const OVERVIEW_SLIDES: OverviewSlide[] = [
  { id: 'title', title: 'Title', note: 'Title layout · audience definition as subtitle' },
  {
    id: 'reach',
    title: 'Competitive reach',
    note: 'Ranked bars · highlighted title · index vs the audience market',
  },
  {
    id: 'demographics',
    title: 'Demographics',
    note: 'Optional · audience vs total · index',
  },
  {
    id: 'profile',
    title: 'Audience profile',
    note: '1–2 slides · themed standout stats vs total',
  },
];

/** Grey size/profile when no audience is selected (Paper 8a / 14c).
 * One-copy-per-market treats each market as the audience, so size/profile stay on.
 */
export function withOverviewSlideSupport(
  slides: OverviewSlide[],
  audience: string,
  opts?: { perMarket?: boolean }
): OverviewSlide[] {
  const hasAudience = Boolean(
    audience &&
    !['total sample', 'total', 'everyone', 'all'].includes(audience.trim().toLowerCase())
  );
  const marketAsAudience = Boolean(opts?.perMarket);
  return slides.map(slide => {
    if (slide.id !== 'profile' && slide.id !== 'size') return slide;
    if (hasAudience || marketAsAudience) {
      return { ...slide, unsupported: false, reason: undefined };
    }
    return {
      ...slide,
      unsupported: true,
      reason:
        slide.id === 'size'
          ? 'Pick an audience to show its size.'
          : 'Pick an audience to profile against the total.',
    };
  });
}

/** How many overview layouts will export (skips greyed size/profile). */
export function supportedOverviewSlideCount(slides: OverviewSlide[]): number {
  return slides.filter(slide => !slide.unsupported).length;
}

/**
 * Prefer a market / country / region column for one-copy-per-group decks.
 * Matches labels and variable names generally (residence, geography, …) — never
 * a specific survey wording.
 */
const MARKET_GROUP_COLUMN_RE =
  /\b(market|region|country|area|geo|geography|territory|nation|state|zone|residence|location|province|county|dma|metro)\b/i;

export function preferMarketGroupColumn(options: { value: string; label: string }[]): string {
  if (!options.length) return '';
  const scored = options
    .map((option, index) => {
      const hay = `${option.label} ${option.value}`;
      const marketLike = MARKET_GROUP_COLUMN_RE.test(hay);
      // Prefer explicit market/country over wave/date-like categoricals.
      const waveLike = /\b(wave|survey\s*wave|field(work)?|period|quarter|month|year)\b/i.test(hay);
      let score = 0;
      if (marketLike) score += 10;
      if (waveLike) score -= 5;
      if (/\b(country|market|region)\b/i.test(hay)) score += 2;
      return { value: option.value, score, index };
    })
    .sort((a, b) => b.score - a.score || a.index - b.index);
  const best = scored[0];
  if (best && best.score > 0) return best.value;
  return options[0]?.value || '';
}

/** Named audiences that already live in one market should not open "one copy per market". */
export function isTotalSampleAudience(audience: string | null | undefined): boolean {
  const text = String(audience || '').trim();
  if (!text) return true;
  return /^total(\s+sample)?$/i.test(text);
}

/**
 * When a named audience has at most one ready market (or the file has one),
 * default the per-market switch off — copies would be identical.
 */
export function shouldDefaultPerMarketOff(args: {
  audience: string | null | undefined;
  readyMarketCount: number;
}): boolean {
  if (isTotalSampleAudience(args.audience)) return false;
  return Math.max(0, Math.floor(Number(args.readyMarketCount) || 0)) <= 1;
}

export type OverviewBuildRequest = {
  audience: string;
  slides: OverviewSlide[];
  headline: boolean;
  footnote: boolean;
  hideLow: boolean;
  lowBaseThreshold: number;
  /** Highlight brand/title on the reach slide (Paper 8a). */
  highlightAnswer?: string;
  /** Competitive set for the reach slide; empty = every title (Paper 8a). */
  competitiveSet?: string[];
  /** What index columns compare against; unset = automatic (the audience's market total). */
  compareTo?: OverviewCompareTo;
  /** Profile slide themes (Paper 8a Swap); empty = auto from the scan. */
  profileThemes?: string[];
  /** When set, build one PowerPoint recipe per selected group value. */
  perMarket?: { groupColumn: string; values: string[] };
  /** Retry only the markets that did not build in this earlier build. */
  retryJobId?: string;
  /** PowerPoint (default) or PDF of the same reach/profile layouts (TEN-206 C4). */
  format?: 'pptx' | 'pdf';
};

/** Index base for the deck: the full total, or any one value of the market column. */
export type OverviewCompareTo =
  | { mode: 'total' }
  | { mode: 'column'; column: string; value: string; label: string };

/** Picker value → API `compare_to`. 'auto' (and unknown values) send nothing. */
export function compareToFromChoice(
  choice: string,
  column: string,
  rows: { value: string; label: string }[]
): OverviewCompareTo | undefined {
  if (choice === 'total') return { mode: 'total' };
  if (!choice.startsWith('value:') || !column) return undefined;
  const value = choice.slice('value:'.length);
  const hit = rows.find(row => row.value === value);
  if (!hit) return undefined;
  return { mode: 'column', column, value: hit.value, label: hit.label };
}

/** Body for /export/deck/overview — auto-builds tables from a saved audience. */
export function overviewDeckPayload(args: {
  audience: string;
  slides: OverviewSlide[];
  options: Record<string, unknown>;
  templateName?: string;
  templateBase64?: string;
  perMarket?: { groupColumn: string; values: string[] };
  /** Retry only the markets that did not build in this earlier build. */
  retryJobId?: string;
  /** `pdf` builds reach/profile pages that match the PowerPoint deck. */
  format?: 'pptx' | 'pdf';
}): string {
  return JSON.stringify({
    ...(args.retryJobId ? { job_id: args.retryJobId, retry_failed: true } : {}),
    audience: args.audience || '',
    slides: args.slides || [],
    options: args.options || {},
    template_name: args.templateName || '',
    ...(args.format === 'pdf' ? { format: 'pdf' } : {}),
    ...(args.templateBase64 ? { template_base64: args.templateBase64 } : {}),
    ...(args.perMarket
      ? {
          per_market: {
            group_column: args.perMarket.groupColumn,
            values: args.perMarket.values,
          },
        }
      : {}),
  });
}

/** Body for /export/deck/batch when saving a market-deck family. */
export function overviewMarketBatchPayload(args: {
  specIds: string[];
  groupColumn: string;
  values: string[];
  name: string;
  audience?: string;
  slides?: OverviewSlide[];
  options?: Record<string, unknown>;
  templateName?: string;
}): string {
  return JSON.stringify({
    spec_ids: args.specIds,
    group_column: args.groupColumn,
    values: args.values,
    name: args.name,
    audience: args.audience || '',
    slides: args.slides || [],
    options: args.options || {},
    template_name: args.templateName || '',
    save_family: true,
  });
}

/** Body for /export/deck/refresh/batch. */
export function refreshDecksBatchPayload(args: {
  familyId?: string;
  deckSpecIds?: string[];
  onlyNewData?: boolean;
}): string {
  return JSON.stringify({
    family_id: args.familyId || '',
    deck_spec_ids: args.deckSpecIds || [],
    only_new_data: args.onlyNewData !== false,
  });
}

export type MarketDeckRow = {
  id: string;
  name: string;
  family_id?: string | null;
  group_label?: string | null;
  group_column_label?: string | null;
  new_data?: boolean;
  export_id?: string | null;
  download_url?: string | null;
  /** True for any saved audience overview, including a single copy. */
  overview?: boolean;
  n_versions?: number;
  n_slides?: number | null;
  wave_label?: string | null;
};

const MARKET_DECK_PREVIEW = 3;

const REACH_LABEL_RE =
  /\b(reach|readership|past\s+\d+\s+days|last\s+\d+\s+days|read or used|titles?\s+read|brand)\b/i;
const REACH_STEM_RE = /\b(reach|readership)\b/i;

/** Titles for the overview reach picker, from the column labels on the file. */
export function reachTitlesFromColumns(
  columns: { label?: string; name?: string }[] | undefined
): string[] {
  const groups = new Map<string, string[]>();
  for (const col of columns || []) {
    const label = String(col.label || col.name || '').trim();
    if (!label || !REACH_LABEL_RE.test(label)) continue;
    const parts = label.split(/\s*[·|~]\s*|\s+[-–—]\s+/);
    const cut = parts[0]?.trim() || label;
    const stem = parts.slice(1).join(' ').trim();
    const short = cut.replace(/\s*\([^)]*(?:reach|brand|total)[^)]*\)\s*/gi, '').trim();
    const title = short || cut || label;
    const bucket = groups.get(stem) || [];
    if (!bucket.includes(title)) bucket.push(title);
    groups.set(stem, bucket);
  }
  const reachGroups = [...groups.entries()].filter(([stem]) => REACH_STEM_RE.test(stem));
  const chosen =
    groups.size > 1 && reachGroups.length
      ? reachGroups.flatMap(([, titles]) => titles)
      : [...groups.values()].flat();
  return chosen.filter((label, index, all) => all.indexOf(label) === index).slice(0, 24);
}

/** Deliverables strip: market copies with New data and Refresh N decks (artboard 10i). */
export function MarketDecksPanel({
  decks,
  busy,
  newWaveLabel,
  onRefresh,
  onDownload,
}: {
  decks: MarketDeckRow[];
  busy?: boolean;
  /** Download the latest built file for a deck (single copies have no other card). */
  onDownload?: (deck: MarketDeckRow) => Promise<void> | void;
  /** Label for the wave that just landed, when known (e.g. "Q4"). */
  newWaveLabel?: string;
  onRefresh: () => Promise<void> | void;
}) {
  const [showAll, setShowAll] = useState(false);
  if (!decks.length) return null;
  const newCount = decks.filter(row => row.new_data).length;
  const isFamily = decks.some(row => row.family_id || row.group_label);
  const columnLabel =
    decks.find(row => row.group_column_label)?.group_column_label ||
    decks.find(row => row.group_label)?.group_label ||
    'group';
  const priorWave =
    decks.find(row => row.wave_label)?.wave_label || (newCount ? 'the previous wave' : '');
  const preview = showAll ? decks : decks.slice(0, MARKET_DECK_PREVIEW);
  const more = showAll ? 0 : Math.max(0, decks.length - MARKET_DECK_PREVIEW);
  const refreshLabel = (() => {
    if (busy) return 'Refreshing…';
    const count = newCount || decks.length;
    const noun = `Refresh ${count} deck${count === 1 ? '' : 's'}`;
    return newWaveLabel ? `${noun} with ${newWaveLabel}` : noun;
  })();
  return (
    <div className="market-decks" data-testid="market-decks">
      <p className="market-decks-eyebrow">
        {isFamily ? `Audience overview · one per ${columnLabel}` : 'Audience overview'}
      </p>
      {newCount ? (
        <div className="market-decks-banner" role="status">
          New data
          {newWaveLabel ? `: ${newWaveLabel} uploaded` : ' uploaded'}
          {`. ${newCount} market deck${newCount === 1 ? '' : 's'} use ${priorWave || 'an earlier wave'}.`}
        </div>
      ) : null}
      <ul>
        {preview.map(deck => {
          const slides = deck.n_slides || OVERVIEW_SLIDES.length;
          const wave = deck.wave_label || (deck.n_versions ? `v${deck.n_versions}` : null);
          return (
            <li key={deck.id}>
              <span>{deck.group_label || deck.name}</span>
              <span className="flow-muted">
                {wave ? `${wave} · ` : ''}
                {slides} slide{slides === 1 ? '' : 's'}
                {onDownload && deck.download_url ? (
                  <>
                    {' · '}
                    <Button
                      type="button"
                      className="flow-link"
                      aria-label={`Download ${deck.group_label || deck.name}`}
                      onClick={() => void onDownload(deck)}
                    >
                      Download
                    </Button>
                  </>
                ) : null}
              </span>
            </li>
          );
        })}
        {more ? (
          <li className="market-decks-more">
            <Button
              type="button"
              className="flow-link"
              aria-label={`Show ${more} more decks`}
              onClick={() => setShowAll(true)}
            >
              + {more} more
            </Button>
          </li>
        ) : null}
      </ul>
      {newCount ? (
        <>
          <p className="flow-muted market-decks-note">
            Refreshing keeps your layout and edits, updates every number and chart, and rewrites
            commentary where numbers moved. Earlier versions stay in history.
          </p>
          <div className="market-decks-actions">
            <Button
              type="button"
              className="flow-btn accent"
              disabled={busy}
              onClick={() => void onRefresh()}
            >
              {refreshLabel}
            </Button>
          </div>
        </>
      ) : (
        <p className="flow-muted market-decks-note">
          {isFamily
            ? `One overview copy per ${columnLabel}. When a new wave is uploaded this set shows New data and a single Refresh button.`
            : 'Saved as a recipe. When a new wave is uploaded this deck shows New data and a Refresh button.'}
        </p>
      )}
    </div>
  );
}

const LOW_BASE_THRESHOLD = 50;

function formatCount(value: number | undefined | null): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  return Math.round(value).toLocaleString('en-GB');
}

/** Shown when no PowerPoint template is set: never claim a template that is not there. */
export const DEFAULT_LAYOUT_LABEL = 'Default layout';
export const DEFAULT_LAYOUT_NOTE =
  'Tensr\u2019s own slide layout with your report theme colours. Replace it to use a PowerPoint template.';

/** The audience overview deck: template, slide list, low-base flags, saved as a recipe. */
export function OverviewDeck({
  audience,
  audiences,
  slides,
  templateName,
  templateSummary,
  datasetId,
  projectLabel,
  dataLabel,
  weightLabel,
  reachTitles,
  projectHighlight,
  onReplaceTemplate,
  onBuild,
  onClose,
}: {
  audience: string;
  audiences?: string[];
  /** When set, replaces the default slide list (e.g. after a low-base scan). */
  slides?: OverviewSlide[];
  templateName?: string;
  /** e.g. "9 layouts · theme colours found" from the uploaded PPTX. */
  templateSummary?: string;
  datasetId?: string;
  /** Project name shown in the dialog eyebrow. */
  projectLabel?: string;
  /** Open file name for the Data section (labels only). */
  dataLabel?: string;
  /** Active weight label, when the project has one. */
  weightLabel?: string;
  /** Reach-set title labels for the competitive-set picker (Paper 8a). */
  reachTitles?: string[];
  /** Project highlighted answer, used as the default highlight title. */
  projectHighlight?: string;
  onReplaceTemplate?: () => void;
  onBuild?: (
    request: OverviewBuildRequest,
    opts?: { onProgress?: (progress: OverviewDeckProgress) => void }
  ) => Promise<OverviewBuildOutcome | void> | OverviewBuildOutcome | void;
  onClose: () => void;
}) {
  const queryClient = useOptionalQueryClient();
  const [chosenAudience, setChosenAudience] = useState(audience || '');
  const [saved, setSaved] = useState(false);
  const [downloadNote, setDownloadNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [buildMessage, setBuildMessage] = useState('');
  const [marketStatus, setMarketStatus] = useState<Record<string, 'building' | 'done' | 'failed'>>(
    {}
  );
  const [activeMarket, setActiveMarket] = useState('');
  /** A build where some markets finished and some did not (built decks are kept). */
  const [partial, setPartial] = useState<OverviewBuildOutcome | null>(null);
  const [downloadError, setDownloadError] = useState('');
  useEffect(() => {
    // Keep the picker on the audience the parent passed (do not snap to Total).
    if (audience) setChosenAudience(audience);
  }, [audience]);
  const [headline, setHeadline] = useState(true);
  const [footnote, setFootnote] = useState(true);
  const [hideLow, setHideLow] = useState(false);
  const [perMarket, setPerMarket] = useState(Boolean(datasetId));
  const [loadedReachTitles, setLoadedReachTitles] = useState<string[]>([]);
  const titleOptions = useMemo(
    () =>
      [...(reachTitles || []), ...loadedReachTitles]
        .map(label => String(label || '').trim())
        .filter(Boolean)
        .filter((label, index, all) => all.indexOf(label) === index),
    [reachTitles, loadedReachTitles]
  );
  const [highlightAnswer, setHighlightAnswer] = useState(() =>
    String(projectHighlight || '').trim()
  );
  const [competitivePicked, setCompetitivePicked] = useState<Record<string, boolean>>({});
  const [competitiveTouched, setCompetitiveTouched] = useState(false);
  useEffect(() => {
    if (!highlightAnswer && projectHighlight) {
      setHighlightAnswer(String(projectHighlight).trim());
    }
  }, [projectHighlight, highlightAnswer]);
  useEffect(() => {
    if (competitiveTouched || !titleOptions.length) return;
    // Default: every title in the reach set is selected (Paper 8a).
    const next: Record<string, boolean> = {};
    titleOptions.forEach(label => {
      next[label] = true;
    });
    setCompetitivePicked(next);
  }, [titleOptions, competitiveTouched]);
  const competitiveSet = useMemo(() => {
    if (!titleOptions.length) return [] as string[];
    // The titles on screen are the reach set. The API does not take the first
    // stored set when the request names none.
    return titleOptions.filter(label => competitivePicked[label] !== false);
  }, [titleOptions, competitivePicked]);
  const [profileThemeOptions, setProfileThemeOptions] = useState<ProfileThemeOption[]>([]);
  const [profileThemes, setProfileThemes] = useState<string[]>([]);
  const [profileThemesTouched, setProfileThemesTouched] = useState(false);
  const [swapThemesOpen, setSwapThemesOpen] = useState(false);
  const [swapDraft, setSwapDraft] = useState<string[]>([]);
  useEffect(() => {
    if (!datasetId) {
      setProfileThemeOptions([]);
      return;
    }
    let cancelled = false;
    void flowJson<{
      ok?: boolean;
      themes?: Array<{ theme?: string; question_count?: number }>;
      defaults?: string[];
    }>(`/datasets/${datasetId}/profile-themes`)
      .then(payload => {
        if (cancelled) return;
        const catalog = (payload.themes || [])
          .map(row => ({
            theme: String(row.theme || '').trim(),
            questionCount: Number(row.question_count) || 0,
          }))
          .filter(row => row.theme);
        setProfileThemeOptions(catalog);
        if (!profileThemesTouched) {
          const defaults = normaliseProfileThemes(
            payload.defaults?.length ? payload.defaults : catalog.slice(0, 2).map(row => row.theme)
          );
          setProfileThemes(defaults);
        }
      })
      .catch(() => {
        if (!cancelled) setProfileThemeOptions([]);
      });
    return () => {
      cancelled = true;
    };
  }, [datasetId, profileThemesTouched]);
  const initial = useMemo(
    () =>
      withOverviewSlideSupport(slides || OVERVIEW_SLIDES, audience || '', {
        perMarket: Boolean(datasetId),
      }),
    [slides, audience, datasetId]
  );
  const [order, setOrder] = useState(initial);
  useEffect(() => {
    setOrder(current => withOverviewSlideSupport(current, chosenAudience, { perMarket }));
  }, [chosenAudience, perMarket]);
  const [groupColumn, setGroupColumn] = useState('');
  const [groupOptions, setGroupOptions] = useState<{ value: string; label: string }[]>([]);
  const [groupValues, setGroupValues] = useState<ColumnValues | null>(null);
  const [weightedCounts, setWeightedCounts] = useState<Record<string, number>>({});
  const [audienceCounts, setAudienceCounts] = useState<Record<string, number>>({});
  const [pickedGroups, setPickedGroups] = useState<Record<string, boolean>>({});
  const [compareChoice, setCompareChoice] = useState('auto');
  const [metaWeightLabel, setMetaWeightLabel] = useState('');
  const [metaDataLabel, setMetaDataLabel] = useState('');
  // Auto-pick once when metadata arrives; do not re-bind to groupColumn or a
  // late fetch can leave the picker on "Choose a column" after a cancelled run.
  const autoPickedGroup = useRef(false);
  // Auto-off once for a single-market named audience; never fight a manual toggle.
  const autoOffSingleMarket = useRef(false);
  const perMarketTouched = useRef(false);
  useEffect(() => {
    autoPickedGroup.current = false;
    autoOffSingleMarket.current = false;
    perMarketTouched.current = false;
    setGroupColumn('');
    setGroupOptions([]);
  }, [datasetId]);
  useEffect(() => {
    if (!datasetId) return;
    let live = true;
    void fetchDatasetMetadata<{
      columns?: {
        name?: string;
        label?: string;
        measure?: string;
        column_kind?: string | null;
        role?: string | null;
        producing_operation?: string | null;
      }[];
      active_weight_label?: string;
      original_filename?: string;
      filename?: string;
    }>(queryClient, datasetId)
      .then(body => {
        if (!live) return;
        const next = (body.columns || [])
          .filter(col => {
            const name = String(col.name || '');
            if (!name || isInternalColumn(name, col) || columnKind(col) === 'id') return false;
            const measure = String(col.measure || '').toLowerCase();
            return measure !== 'numeric' && measure !== 'text' && measure !== 'datetime';
          })
          .map(col => ({
            value: String(col.name || ''),
            label: String(col.label || col.name || '').trim() || String(col.name || ''),
          }));
        setGroupOptions(next);
        if (!autoPickedGroup.current) {
          const preferred = preferMarketGroupColumn(next);
          if (preferred) {
            autoPickedGroup.current = true;
            setGroupColumn(preferred);
          }
        }
        const weight = String(body.active_weight_label || '').trim();
        if (weight) setMetaWeightLabel(weight);
        const file = String(body.original_filename || body.filename || '').trim();
        const titles = reachTitlesFromColumns(body.columns);
        if (titles.length) setLoadedReachTitles(titles);
        if (file) setMetaDataLabel(file);
      })
      .catch(() => {
        if (live) setGroupOptions([]);
      });
    return () => {
      live = false;
    };
  }, [datasetId]);
  useEffect(() => {
    const wantsValues =
      perMarket ||
      (Boolean(chosenAudience?.trim()) && !/^total(\s+sample)?$/i.test(chosenAudience.trim()));
    if (!datasetId || !wantsValues || !groupColumn) {
      setGroupValues(null);
      setWeightedCounts({});
      setAudienceCounts({});
      return;
    }
    let live = true;
    const audienceSelected =
      Boolean(chosenAudience?.trim()) && !/^total(\s+sample)?$/i.test(chosenAudience.trim());
    const audienceQuery = audienceSelected
      ? `?audience=${encodeURIComponent(chosenAudience.trim())}`
      : '';
    void flowJson<ColumnValues>(
      `/datasets/${datasetId}/columns/${encodeURIComponent(groupColumn)}/values${audienceQuery}`
    )
      .then(body => {
        if (!live) return;
        setGroupValues(body);
        setWeightedCounts(
          body.weighted_counts && typeof body.weighted_counts === 'object'
            ? body.weighted_counts
            : {}
        );
        setAudienceCounts(
          body.audience_counts && typeof body.audience_counts === 'object'
            ? body.audience_counts
            : {}
        );
        const weight = String(body.weight_label || '').trim();
        if (weight) setMetaWeightLabel(weight);
        setPickedGroups(
          Object.fromEntries(
            (body.values || []).map(value => {
              const count = Number(body.counts?.[value] ?? 0);
              const audienceN = Number(
                body.audience_counts?.[value] ?? body.weighted_counts?.[value] ?? count
              );
              const noAudience = audienceSelected && !(audienceN > 0);
              return [value, !noAudience && count >= LOW_BASE_THRESHOLD];
            })
          )
        );
      })
      .catch(() => {
        if (live) {
          setGroupValues(null);
          setWeightedCounts({});
          setAudienceCounts({});
        }
      });
    return () => {
      live = false;
    };
  }, [datasetId, perMarket, groupColumn, chosenAudience]);
  const groupColumnLabel =
    groupOptions.find(option => option.value === groupColumn)?.label || 'Market';
  const audienceSelected = Boolean(
    chosenAudience?.trim() && !/^total(\s+sample)?$/i.test(chosenAudience.trim())
  );
  const marketRows = useMemo(() => {
    const values = groupValues?.values || [];
    return values.map(value => {
      const respondents = Number(groupValues?.counts?.[value] ?? 0);
      const audienceN = Number(audienceCounts[value] ?? weightedCounts[value] ?? NaN);
      const noAudience = audienceSelected && !(audienceN > 0);
      const lowBase = !noAudience && respondents < LOW_BASE_THRESHOLD;
      return {
        value,
        label: valueLabel(value, groupValues?.value_labels),
        respondents,
        people: weightedCounts[value],
        lowBase,
        noAudience,
      };
    });
  }, [groupValues, weightedCounts, audienceCounts, audienceSelected]);
  const compareRows = useMemo(
    () =>
      marketRows
        .filter(row => !row.noAudience)
        .map(row => ({ value: row.value, label: row.label })),
    [marketRows]
  );
  const compareTo = useMemo(
    () => compareToFromChoice(compareChoice, groupColumn, compareRows),
    [compareChoice, groupColumn, compareRows]
  );
  // Low-base rows can be hidden; "no audience" rows stay listed so the status is readable.
  const visibleMarkets = hideLow ? marketRows.filter(row => !row.lowBase) : marketRows;
  const selectedMarkets = visibleMarkets.filter(
    row => !row.lowBase && !row.noAudience && pickedGroups[row.value] !== false
  );
  useEffect(() => {
    // After market values load: named audiences with one ready market should not
    // sit on "one copy per market" by default (copies would be identical).
    if (!datasetId || !perMarket || !groupValues) return;
    if (perMarketTouched.current || autoOffSingleMarket.current) return;
    const ready = marketRows.filter(row => !row.lowBase && !row.noAudience).length;
    if (!shouldDefaultPerMarketOff({ audience: chosenAudience, readyMarketCount: ready })) {
      return;
    }
    autoOffSingleMarket.current = true;
    setPerMarket(false);
  }, [datasetId, perMarket, groupValues, marketRows, chosenAudience]);
  const move = (index: number, direction: -1 | 1) => {
    const next = index + direction;
    if (next < 0 || next >= order.length) return;
    const copy = order.slice();
    const [item] = copy.splice(index, 1);
    if (!item) return;
    copy.splice(next, 0, item);
    setOrder(copy);
    setSaved(false);
  };
  const build = (opts?: { retryFailed?: boolean; format?: 'pptx' | 'pdf' }) => {
    const retryJobId = opts?.retryFailed ? partial?.jobId : undefined;
    const format = opts?.format === 'pdf' ? 'pdf' : 'pptx';
    if (!onBuild) {
      setSaved(true);
      return;
    }
    const values = selectedMarkets.map(row => row.value);
    if (perMarket) {
      if (!groupColumn.trim()) {
        setError('Choose a column to make one copy per market.');
        return;
      }
      if (!values.length) {
        setError('Choose at least one market value.');
        return;
      }
    }
    setBusy(true);
    setError('');
    setDownloadError('');
    setDownloadNote('');
    setBuildMessage(
      retryJobId
        ? 'Retrying the markets that did not build…'
        : format === 'pdf'
          ? 'Building the PDF…'
          : perMarket
            ? 'Building overview tables…'
            : 'Building the PowerPoint file…'
    );
    // A retry keeps the built markets showing Done; a new build starts clean.
    if (!retryJobId) {
      setMarketStatus({});
      setPartial(null);
    }
    setActiveMarket('');
    const buildAudience =
      chosenAudience.trim() ||
      (audiences && audiences.length ? 'Total sample' : audience || 'Total sample');
    const nDecks = perMarket ? values.length : 1;
    const doneMarkets = new Set<string>();
    void Promise.resolve(
      onBuild(
        {
          audience: buildAudience,
          slides: order,
          headline,
          footnote,
          hideLow,
          lowBaseThreshold: LOW_BASE_THRESHOLD,
          ...((highlightAnswer.trim() || titleOptions[0] || '').trim()
            ? { highlightAnswer: (highlightAnswer.trim() || titleOptions[0] || '').trim() }
            : {}),
          ...(competitiveSet.length ? { competitiveSet } : {}),
          ...(compareTo ? { compareTo } : {}),
          ...(profileThemesTouched && profileThemes.length
            ? { profileThemes: normaliseProfileThemes(profileThemes) }
            : {}),
          ...(perMarket ? { perMarket: { groupColumn, values } } : {}),
          ...(retryJobId ? { retryJobId } : {}),
          ...(format === 'pdf' ? { format: 'pdf' as const } : {}),
        },
        {
          onProgress: progress => {
            setBuildMessage(progress.message || 'Building…');
            if (progress.doneValues || progress.failedMarkets) {
              // The server knows which markets are built, whichever worker run built them.
              setMarketStatus(current => {
                const next = { ...current };
                (progress.doneValues || []).forEach(done => {
                  doneMarkets.add(done);
                  next[done] = 'done';
                });
                (progress.failedMarkets || []).forEach(miss => {
                  next[miss.value] = 'failed';
                });
                return next;
              });
            }
            const value = String(progress.marketValue || '').trim();
            const label = String(progress.marketLabel || '').trim();
            if (value || label) {
              const key =
                values.find(item => item === value) ||
                marketRows.find(row => row.label === label)?.value ||
                value ||
                label;
              if (key) {
                setActiveMarket(key);
                setMarketStatus(current => {
                  const next = { ...current };
                  if (key && !doneMarkets.has(key) && next[key] !== 'failed') {
                    next[key] = 'building';
                  }
                  // Without a server list, markets before the active one are done.
                  const idx = values.indexOf(key);
                  if (idx > 0 && !progress.doneValues) {
                    values.slice(0, idx).forEach(prior => {
                      doneMarkets.add(prior);
                      next[prior] = 'done';
                    });
                  }
                  return next;
                });
              }
            }
          },
        }
      )
    )
      .then(result => {
        setBuildMessage('');
        setActiveMarket('');
        if (result && typeof result === 'object' && result.partial) {
          // Some markets built. Keep them, say which did not, and offer a retry for just those.
          setPartial(result);
          setSaved(false);
          setMarketStatus(() => {
            const next: Record<string, 'building' | 'done' | 'failed'> = {};
            result.built.forEach(item => {
              next[item.value] = 'done';
            });
            result.failed.forEach(item => {
              next[item.value] = 'failed';
            });
            return next;
          });
          return;
        }
        setPartial(null);
        setSaved(true);
        setMarketStatus(current => {
          const next = { ...current };
          values.forEach(value => {
            next[value] = 'done';
          });
          return next;
        });
        setDownloadNote(
          format === 'pdf'
            ? `Downloaded the PDF for ${buildAudience}.`
            : perMarket
              ? `Downloaded ${nDecks} deck${nDecks === 1 ? '' : 's'} for ${buildAudience}.`
              : `Downloaded the overview deck for ${buildAudience}.`
        );
      })
      .catch(err => {
        const message = err instanceof Error ? err.message : 'The deck did not build.';
        setError(message);
        setBuildMessage('');
        setMarketStatus(current => {
          const next = { ...current };
          const failed =
            Object.keys(next).find(key => next[key] === 'building') ||
            values.find(value => next[value] === 'building');
          if (failed) next[failed] = 'failed';
          return next;
        });
      })
      .finally(() => setBusy(false));
  };
  const eyebrow = projectLabel ? `${projectLabel} · Report` : 'Report';
  const title = perMarket
    ? 'New audience overview · one copy per market'
    : 'New audience overview deck';
  const primaryLabel = busy
    ? buildMessage
      ? buildMessage.replace(/\.\.\.$/, '…').slice(0, 42)
      : 'Building…'
    : error
      ? 'Retry'
      : perMarket
        ? `Build ${selectedMarkets.length} deck${selectedMarkets.length === 1 ? '' : 's'}`
        : `Build ${order.length} slides`;
  const failedCount = partial?.failed.length ?? 0;
  const builtCount = partial?.built.length ?? 0;
  const retryLabel = `Retry ${failedCount} failed`;
  const builtByValue = useMemo(() => {
    const map = new Map<string, { filename?: string; export_id?: string; download_url?: string }>();
    (partial?.built || []).forEach(item => map.set(item.value, item));
    return map;
  }, [partial]);
  const failedByValue = useMemo(() => {
    const map = new Map<string, { reason?: string }>();
    (partial?.failed || []).forEach(item => map.set(item.value, item));
    return map;
  }, [partial]);
  const downloadBuilt = (downloadUrl: string | undefined, filename: string | undefined) => {
    if (!downloadUrl) return;
    setDownloadError('');
    void import('@/lib/dataset-job')
      .then(mod =>
        mod.downloadJobFile(
          { download_url: downloadUrl, filename: filename || 'deck.pptx' },
          filename || 'deck.pptx'
        )
      )
      .catch(() => setDownloadError('That deck could not be downloaded. Try again.'));
  };
  const shownData = dataLabel || metaDataLabel;
  const shownWeight = weightLabel || metaWeightLabel;
  const setupColumn = (
    <div className="deck-setup">
      <section className="deck-setup-section">
        <h3>Audience</h3>
        {audiences && audiences.length ? (
          <ChoiceSelect
            aria-label="Audience"
            className="flow-input deck-setup-field"
            value={chosenAudience}
            onValueChange={value => {
              setChosenAudience(value);
              setSaved(false);
            }}
            options={[
              { value: '', label: 'Total sample' },
              ...audiences.map(name => ({ value: name, label: name })),
            ]}
          />
        ) : (
          <p className="deck-setup-field">{chosenAudience || audience || 'Total sample'}</p>
        )}
        <p className="flow-muted">Compared with: Total sample</p>
      </section>
      {(shownData || shownWeight) && (
        <section className="deck-setup-section">
          <h3>Data</h3>
          {shownData ? (
            <div className="deck-setup-field deck-setup-data">
              <span>{shownData}</span>
              <span className="flow-muted">Latest</span>
            </div>
          ) : null}
          {shownWeight ? <p className="flow-muted">Weight: {shownWeight}</p> : null}
        </section>
      )}
      <section className="deck-setup-section">
        <h3>PowerPoint template</h3>
        <div className="deck-setup-template">
          <div className="deck-template-thumb" aria-hidden />
          <div className="deck-setup-template-copy">
            <p>{templateName || DEFAULT_LAYOUT_LABEL}</p>
            {templateName ? (
              templateSummary ? (
                <p className="flow-muted">{templateSummary}</p>
              ) : null
            ) : (
              <p className="flow-muted">{DEFAULT_LAYOUT_NOTE}</p>
            )}
          </div>
          {onReplaceTemplate ? (
            <Button type="button" className="flow-btn linkish" onClick={onReplaceTemplate}>
              Replace
            </Button>
          ) : null}
        </div>
        <p className="flow-muted">
          {templateName
            ? 'Each slide uses the template\u2019s own layout and placeholders. Charts and tables stay editable in PowerPoint.'
            : 'Charts and tables stay editable in PowerPoint.'}
        </p>
      </section>
      <section className="deck-setup-section">
        <h3>Reach and profile</h3>
        <label className="deck-setup-label" htmlFor="overview-highlight-title">
          Highlight title
        </label>
        {titleOptions.length ? (
          <ChoiceSelect
            aria-label="Highlight title"
            className="flow-input deck-setup-field"
            value={highlightAnswer || titleOptions[0] || ''}
            onValueChange={value => {
              setHighlightAnswer(value);
              setSaved(false);
            }}
            options={titleOptions.map(label => ({ value: label, label }))}
          />
        ) : (
          <Input
            aria-label="Highlight title"
            className="flow-input deck-setup-field"
            value={highlightAnswer}
            placeholder="Highest reach title (default)"
            onChange={event => {
              setHighlightAnswer(event.target.value);
              setSaved(false);
            }}
          />
        )}
        <p className="flow-muted">
          {projectHighlight && highlightAnswer === projectHighlight
            ? 'From project · change'
            : 'Defaults to the highest-reach title when blank'}
        </p>
        <p className="deck-setup-label">Competitive set</p>
        {titleOptions.length ? (
          <div className="deck-competitive-set">
            {titleOptions
              .filter(label => label !== (highlightAnswer || titleOptions[0]))
              .map(label => (
                <label key={label} className="deck-check">
                  <Checkbox
                    checked={competitivePicked[label] !== false}
                    onCheckedChange={on => {
                      setCompetitiveTouched(true);
                      setCompetitivePicked(current => ({
                        ...current,
                        [label]: on === true,
                      }));
                      setSaved(false);
                    }}
                  />
                  <span>{label}</span>
                </label>
              ))}
            <p className="flow-muted">Defaults to every title in the reach set</p>
          </div>
        ) : (
          <p className="flow-muted">Defaults to every title in the reach set</p>
        )}
        <label className="deck-setup-label" htmlFor="overview-compare-to">
          Index against
        </label>
        <ChoiceSelect
          aria-label="Index against"
          className="flow-input deck-setup-field"
          value={compareChoice}
          onValueChange={value => {
            setCompareChoice(value);
            setSaved(false);
          }}
          options={[
            { value: 'auto', label: "The audience's market total (automatic)" },
            { value: 'total', label: 'Total sample, all markets' },
            ...compareRows.map(row => ({
              value: `value:${row.value}`,
              label: `${groupColumnLabel}: ${row.label}`,
            })),
          ]}
        />
        <p className="flow-muted">
          Automatic indexes a one-market audience against that market&apos;s total, and any other
          audience against the total sample.
        </p>
        <p className="deck-setup-label">Profile themes</p>
        <div className="deck-profile-themes" data-testid="overview-profile-themes">
          {(profileThemes.length
            ? profileThemes
            : profileThemeOptions.slice(0, 2).map(row => row.theme)
          ).map(theme => (
            <span key={theme} className="deck-profile-theme-pill">
              {theme}
            </span>
          ))}
          <Button
            type="button"
            className="deck-profile-theme-swap"
            data-testid="overview-swap-themes"
            disabled={!profileThemeOptions.length}
            onClick={() => {
              setSwapDraft(
                normaliseProfileThemes(
                  profileThemes.length
                    ? profileThemes
                    : profileThemeOptions.slice(0, 2).map(row => row.theme)
                )
              );
              setSwapThemesOpen(true);
            }}
          >
            Swap themes…
          </Button>
        </div>
        <p className="flow-muted">Auto-picked from the strongest significant sections</p>
      </section>
      <section className="deck-setup-section">
        <h3>On every slide</h3>
        <label className="deck-check">
          <Checkbox
            checked={headline}
            onCheckedChange={on => {
              setHeadline(on === true);
              setSaved(false);
            }}
          />
          <span>Headline written from the numbers</span>
        </label>
        <label className="deck-check">
          <Checkbox
            checked={footnote}
            onCheckedChange={on => {
              setFootnote(on === true);
              setSaved(false);
            }}
          />
          <span>Base, weight and source footnote</span>
        </label>
        <label className="deck-check">
          <Checkbox
            checked={hideLow}
            onCheckedChange={on => {
              setHideLow(on === true);
              setSaved(false);
            }}
          />
          <span>Hide groups with base under {LOW_BASE_THRESHOLD}</span>
        </label>
        {datasetId ? (
          <label className="deck-per-market">
            <span>
              <strong>One copy per market</strong>
              <span className="flow-muted">
                {' '}
                Separate deck for each value; refresh together when data changes
              </span>
            </span>
            <Switch
              checked={perMarket}
              onCheckedChange={on => {
                perMarketTouched.current = true;
                setPerMarket(on);
                setSaved(false);
              }}
              aria-label="One copy per market"
            />
          </label>
        ) : null}
      </section>
      <div className="deck-recipe-note">
        <p>Saved as a recipe</p>
        <p className="flow-muted">
          Rebuild this deck for another audience or a new wave from Report → Recipes.
        </p>
      </div>
    </div>
  );
  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent
        className={
          perMarket ? 'share-dialog deck-builder deck-builder-markets' : 'share-dialog deck-builder'
        }
      >
        <div className="deck-builder-head">
          <DialogHeader className="deck-builder-titles">
            <DialogDescription>{eyebrow}</DialogDescription>
            <DialogTitle>{title}</DialogTitle>
          </DialogHeader>
          <div className="deck-builder-actions">
            <Button type="button" className="flow-btn" onClick={onClose}>
              {partial && !busy ? 'Close' : 'Cancel'}
            </Button>
            {!perMarket && !partial ? (
              <Button
                type="button"
                className="flow-btn"
                disabled={busy}
                onClick={() => build({ format: 'pdf' })}
                data-testid="overview-deck-export-pdf"
              >
                Export PDF
              </Button>
            ) : null}
            <Button
              type="button"
              className="flow-btn primary"
              disabled={busy || (perMarket && selectedMarkets.length === 0)}
              onClick={() =>
                partial && !busy && failedCount ? build({ retryFailed: true }) : build()
              }
              data-testid={partial && !busy ? 'overview-deck-retry-failed' : undefined}
            >
              {partial && !busy && failedCount ? retryLabel : primaryLabel}
            </Button>
          </div>
        </div>
        <div className={perMarket ? 'deck-columns deck-columns-markets' : 'deck-columns'}>
          {setupColumn}
          {perMarket ? (
            <div className="deck-markets" data-testid="overview-per-market">
              <div className="deck-markets-head">
                <div>
                  <h3>
                    {partial
                      ? `Market decks · ${builtCount} of ${builtCount + failedCount} built, ${failedCount} failed`
                      : `Market decks · ${selectedMarkets.length} of ${visibleMarkets.length} selected`}
                  </h3>
                  <p className="flow-muted">
                    {partial ? (
                      'Built decks are kept and can be downloaded now. Retry builds only the failed markets.'
                    ) : (
                      <>
                        One deck per value of {groupColumnLabel}. Same{' '}
                        {supportedOverviewSlideCount(order)}
                        {' slides '}
                        in each, built on that market&apos;s audience.
                      </>
                    )}
                  </p>
                </div>
                <label className="deck-markets-column">
                  <span className="flow-muted">Market column</span>
                  <ChoiceSelect
                    aria-label="Market column"
                    className="flow-input"
                    value={groupColumn}
                    onValueChange={value => {
                      setGroupColumn(value);
                      setSaved(false);
                    }}
                    options={groupOptions}
                    placeholder="Choose a column"
                  />
                </label>
              </div>
              {partial ? (
                <div className="deck-markets-result" data-testid="overview-deck-partial">
                  <div>
                    <p className="deck-markets-result-title">
                      {builtCount} deck{builtCount === 1 ? '' : 's'} built.{' '}
                      {failedCount === 1
                        ? `${partial.failed[0]?.label || 'One market'} did not finish.`
                        : `${failedCount} markets did not finish.`}
                    </p>
                    <p className="flow-muted">
                      The built decks are saved in Deliverables. Retry builds only the{' '}
                      {failedCount === 1 ? 'one' : failedCount} that failed.
                    </p>
                    {downloadError ? <p className="flow-error">{downloadError}</p> : null}
                  </div>
                  {partial.downloadUrl ? (
                    <Button
                      type="button"
                      className="flow-btn"
                      onClick={() => downloadBuilt(partial.downloadUrl, partial.filename)}
                      data-testid="overview-deck-download-built"
                    >
                      Download {builtCount} built deck{builtCount === 1 ? '' : 's'}
                    </Button>
                  ) : null}
                </div>
              ) : null}
              <div className="deck-markets-table" role="table" aria-label="Market decks">
                <div className="deck-markets-row head" role="row">
                  <span className="check" role="columnheader" />
                  <span role="columnheader">Market</span>
                  <span className="num" role="columnheader">
                    Respondents
                  </span>
                  <span className="num" role="columnheader">
                    Audience (people)
                  </span>
                  <span className="status" role="columnheader">
                    Status
                  </span>
                </div>
                {visibleMarkets.length === 0 ? (
                  <p className="flow-muted deck-markets-empty">
                    {groupColumn ? 'Fetching values…' : 'Choose a column first.'}
                  </p>
                ) : (
                  visibleMarkets.map(row => {
                    const skipped = row.lowBase || row.noAudience;
                    const checked = !skipped && pickedGroups[row.value] !== false;
                    const buildState = marketStatus[row.value];
                    let statusLabel = 'Ready';
                    let statusClass = 'status ready';
                    if (row.noAudience) {
                      statusLabel = 'No audience in this market';
                      statusClass = 'status warn';
                    } else if (row.lowBase) {
                      statusLabel = `Base under ${LOW_BASE_THRESHOLD} · skipped`;
                      statusClass = 'status warn';
                    } else if (buildState === 'building' || activeMarket === row.value) {
                      statusLabel = 'Building…';
                      statusClass = 'status building';
                    } else if (buildState === 'done') {
                      statusLabel = 'Done';
                      statusClass = 'status ready';
                    } else if (buildState === 'failed') {
                      statusLabel = 'Failed';
                      statusClass = 'status warn';
                    }
                    const builtCopy = partial && !busy ? builtByValue.get(row.value) : undefined;
                    const missed = partial && !busy ? failedByValue.get(row.value) : undefined;
                    return (
                      <label
                        key={row.value}
                        className={skipped ? 'deck-markets-row skipped' : 'deck-markets-row'}
                        role="row"
                      >
                        <span className="check">
                          <Checkbox
                            checked={checked}
                            disabled={skipped || busy}
                            onCheckedChange={on => {
                              if (skipped) return;
                              setPickedGroups(current => ({
                                ...current,
                                [row.value]: on === true,
                              }));
                              setSaved(false);
                            }}
                            aria-label={row.label}
                          />
                        </span>
                        <span>{row.label}</span>
                        <span className="num">{formatCount(row.respondents)}</span>
                        <span className="num">{formatCount(row.people)}</span>
                        {builtCopy?.download_url ? (
                          <span className={statusClass}>
                            <Button
                              type="button"
                              className="deck-markets-link"
                              data-testid={`overview-deck-download-${row.value}`}
                              onClick={event => {
                                event.preventDefault();
                                downloadBuilt(builtCopy.download_url, builtCopy.filename);
                              }}
                            >
                              Done · Download
                            </Button>
                          </span>
                        ) : missed ? (
                          <span className={statusClass}>
                            <Button
                              type="button"
                              className="deck-markets-link"
                              title={missed.reason || undefined}
                              data-testid={`overview-deck-retry-${row.value}`}
                              onClick={event => {
                                event.preventDefault();
                                build({ retryFailed: true });
                              }}
                            >
                              Failed · Retry
                            </Button>
                          </span>
                        ) : (
                          <span className={statusClass}>{statusLabel}</span>
                        )}
                      </label>
                    );
                  })
                )}
              </div>
              <div className="deck-markets-foot">
                <p className="flow-muted">
                  Decks are saved as one set. When a new wave is uploaded the set shows &quot;New
                  data&quot; and a single Refresh button, and your layout and edits are kept (see
                  Refresh with a new wave).
                </p>
                <p className="flow-muted">
                  Markets under the base threshold are skipped; change the threshold in the options
                  on the left.
                </p>
              </div>
            </div>
          ) : (
            <div className="deck-slides">
              <p>Slides · drag to reorder</p>
              <ol>
                {order.map((slide, index) => {
                  const showLow = Boolean(slide.lowBase || slide.lowBaseNote) && !hideLow;
                  const unsupported = Boolean(slide.unsupported);
                  const rowClass = [
                    showLow ? 'deck-slide-low' : '',
                    unsupported ? 'deck-slide-unsupported' : '',
                  ]
                    .filter(Boolean)
                    .join(' ');
                  return (
                    <li key={slide.id} className={rowClass || undefined}>
                      <span>{index + 1}</span>
                      <span>
                        {slide.title}
                        <span
                          className={
                            unsupported
                              ? 'deck-unsupported-note'
                              : showLow
                                ? 'deck-low-note'
                                : 'flow-muted'
                          }
                        >
                          {unsupported
                            ? ` · ${slide.reason || 'Not available for this file'}`
                            : showLow
                              ? ` · ${slide.lowBaseNote || 'shown with a low-base note'}`
                              : ''}{' '}
                          {unsupported ? '' : slide.note}
                        </span>
                      </span>
                      <Button type="button" className="flow-btn" onClick={() => move(index, -1)}>
                        Up
                      </Button>
                      <Button type="button" className="flow-btn" onClick={() => move(index, 1)}>
                        Down
                      </Button>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}
        </div>
        {busy && buildMessage ? (
          <p className="flow-muted deck-builder-saved" data-testid="overview-deck-progress">
            {buildMessage}
          </p>
        ) : null}
        {error ? (
          <div className="deck-builder-error-row" data-testid="overview-deck-error">
            <p className="flow-error deck-builder-error">{error}</p>
            <Button
              type="button"
              className="flow-btn"
              disabled={busy}
              onClick={() => build()}
              data-testid="overview-deck-retry"
            >
              Retry
            </Button>
          </div>
        ) : null}
        {saved ? (
          <p className="flow-muted deck-builder-saved" data-testid="overview-deck-saved">
            {downloadNote ? `${downloadNote} ` : ''}
            {perMarket
              ? 'Saved one recipe per market. Refresh them together when new data arrives.'
              : 'Saved as a recipe. The original deck is unchanged.'}
          </p>
        ) : null}
        {swapThemesOpen ? (
          <div className="deck-profile-theme-swap-panel" data-testid="overview-swap-themes-dialog">
            <div className="deck-builder-head">
              <DialogHeader className="deck-builder-titles">
                <DialogTitle>Swap profile themes</DialogTitle>
                <DialogDescription>
                  Pick up to {PROFILE_THEME_CAP} questionnaire sections for the audience profile
                  slide. Themes come from the file&apos;s questions — no standout scan.
                </DialogDescription>
              </DialogHeader>
              <div className="deck-builder-actions">
                <Button type="button" className="flow-btn" onClick={() => setSwapThemesOpen(false)}>
                  Cancel
                </Button>
                <Button
                  type="button"
                  className="flow-btn primary"
                  disabled={!swapDraft.length}
                  onClick={() => {
                    setProfileThemes(normaliseProfileThemes(swapDraft));
                    setProfileThemesTouched(true);
                    setSaved(false);
                    setSwapThemesOpen(false);
                  }}
                >
                  Use these themes
                </Button>
              </div>
            </div>
            <div className="deck-profile-theme-picker">
              {profileThemeOptions.map(row => {
                const checked = swapDraft.some(
                  label => label.toLowerCase() === row.theme.toLowerCase()
                );
                const atCap = !checked && swapDraft.length >= PROFILE_THEME_CAP;
                return (
                  <label key={row.theme} className="deck-check">
                    <Checkbox
                      checked={checked}
                      disabled={atCap}
                      onCheckedChange={on => {
                        setSwapDraft(current => {
                          if (on === true) {
                            return normaliseProfileThemes([...current, row.theme]);
                          }
                          return current.filter(
                            label => label.toLowerCase() !== row.theme.toLowerCase()
                          );
                        });
                      }}
                    />
                    <span>
                      {row.theme}
                      {row.questionCount ? (
                        <span className="flow-muted"> · {row.questionCount}</span>
                      ) : null}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

export type WaveRefreshBuildRequest = {
  kept: Record<string, boolean>;
  /** Keyed by previous column name. */
  dropped: Record<string, boolean>;
  /** Questions picked by hand from the new file (previous name → next name). */
  picked: Record<string, string>;
  /** column_map / exclude_previous / variables for the build. */
  plan: WaveRefreshPlan;
  fileName: string;
  matchedByName: string[];
  matchedByLabel: { previous: string; next: string; label: string }[];
  missing: string[];
};

/** After a successful update, stay on step 3 with the final movers (TEN-150 C1). */
export type WaveRefreshBuildResult = {
  movers?: WaveMover[];
  reviewMoved?: boolean;
  weightNote?: string;
};

/** A new wave matched onto a saved deck. The original deck and file stay as they are. */
export function WaveRefresh({
  previous,
  next,
  fileName,
  deckLabel,
  audienceLabel,
  audienceCarryNote,
  movers = [],
  difference = null,
  choosingFile,
  onPickFile,
  onBuild,
  onClose,
  variant = 'report',
  contextLine,
  outputCount,
  heldCount,
  heldQuestionLabel,
}: {
  previous: WaveColumn[];
  next: WaveColumn[];
  fileName?: string;
  deckLabel?: string;
  audienceLabel?: string;
  audienceCarryNote?: string;
  movers?: WaveMover[];
  /** Variables added or dropped, label and code changes, derived variables that may break. */
  difference?: WaveDifference | null;
  choosingFile?: boolean;
  /** Opens a file picker; parent uploads and supplies `next` + `fileName`. */
  onPickFile?: (file: File) => void | Promise<void>;
  onBuild?: (
    request: WaveRefreshBuildRequest,
    helpers: { onProgress: (message: string) => void }
  ) => void | Promise<void | WaveRefreshBuildResult>;
  onClose: () => void;
  /** Sources entry (Paper TEN-150) vs Report › Refresh wave (8b). */
  variant?: 'report' | 'sources';
  contextLine?: string;
  outputCount?: number;
  /** Outputs held until an unmatched question is mapped (Sources rail). */
  heldCount?: number;
  heldQuestionLabel?: string;
}) {
  const matched = matchWave(previous, next);
  const hasNext = next.length > 0 || Boolean(fileName);
  const [step, setStep] = useState<'file' | 'matches' | 'moved'>(hasNext ? 'matches' : 'file');
  const [kept, setKept] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(matched.byLabel.map(item => [item.previous, true]))
  );
  const [dropped, setDropped] = useState<Record<string, boolean>>({});
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const [finishedMovers, setFinishedMovers] = useState<WaveMover[] | null>(null);
  const [weightNote, setWeightNote] = useState('');
  const [updateFinished, setUpdateFinished] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const shownMovers = finishedMovers ?? movers;

  useEffect(() => {
    if (hasNext && step === 'file') setStep('matches');
  }, [hasNext, step]);

  const labelMatchKey = matched.byLabel.map(item => item.previous).join('|');
  useEffect(() => {
    setKept(Object.fromEntries(matched.byLabel.map(item => [item.previous, true])));
  }, [labelMatchKey]);

  // A new file invalidates hand picks and drops made against the old one.
  const nextKey = next.map(column => column.name).join('|');
  useEffect(() => {
    setPicked({});
    setDropped({});
  }, [nextKey]);

  const choices = { kept, picked, dropped };
  const sourceName = fileName || 'the new file';
  const pickerFor = (previousName: string, previousLabel: string) => {
    const options = pickableNextColumns(next, matched, choices, previousName).map(column => ({
      value: column.name,
      label: column.label || column.name,
      keywords: column.name,
    }));
    return (
      <ChoiceSelect
        searchable
        aria-label={`Question in ${sourceName} for ${previousLabel}`}
        className="flow-input wave-refresh-picker"
        value={picked[previousName] || ''}
        onValueChange={value => {
          setPicked(current => ({ ...current, [previousName]: value }));
          if (value) setDropped(current => ({ ...current, [previousName]: false }));
        }}
        options={options}
        placeholder={`Pick a question from ${sourceName}…`}
      />
    );
  };

  const previousByName = useMemo(
    () => new Map(previous.map(column => [column.name, column])),
    [previous]
  );

  const brokenRows = brokenVariableRows(difference);
  const labelMatchedLabels = new Set(
    matched.byLabel.flatMap(item =>
      [previousByName.get(item.previous)?.label || item.previous, item.label].map(text =>
        text.trim().toLowerCase()
      )
    )
  );
  const nameMatchedBandRows = (difference?.code_changes || [])
    .filter(
      change =>
        !labelMatchedLabels.has(
          String(change.label || '')
            .trim()
            .toLowerCase()
        )
    )
    .map(change => ({ label: change.label, note: answerBandsNote(difference, change.label) }))
    .filter(row => row.label && row.note);
  const needsLook =
    matched.byLabel.length > 0 ||
    matched.missing.length > 0 ||
    brokenRows.length > 0 ||
    nameMatchedBandRows.length > 0;
  const [copied, setCopied] = useState(false);
  const copyDifferences = async () => {
    if (!difference?.text) return;
    try {
      await navigator.clipboard?.writeText(difference.text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Could not copy. Select the text in the list instead.');
    }
  };

  const build = async () => {
    if (!onBuild) {
      onClose();
      return;
    }
    setBusy(true);
    setError('');
    setProgress('');
    setWaveSwapInProgress(true);
    try {
      const result = await onBuild(
        {
          kept,
          dropped,
          picked,
          plan: waveRefreshPlan(previous, next, matched, choices),
          fileName: fileName || '',
          matchedByName: matched.byName,
          matchedByLabel: matched.byLabel,
          missing: matched.missing,
        },
        { onProgress: setProgress }
      );
      if (result?.movers && Array.isArray(result.movers)) {
        setFinishedMovers(result.movers);
      }
      if (result?.weightNote) setWeightNote(result.weightNote);
      if (result?.reviewMoved) {
        setUpdateFinished(true);
        setStep('moved');
        setProgress('');
        return;
      }
      onClose();
    } catch (err) {
      const failed = err as Error & { jobId?: string };
      setError(failed instanceof Error ? failed.message : 'Could not build the new version.');
    } finally {
      setWaveSwapInProgress(false);
      setBusy(false);
    }
  };

  const stepFile = fileName ? `✓ Choose file · ${fileName}` : '1 · Choose file';
  const fromSources = variant === 'sources';
  const rerunCopy = fromSources
    ? waveRerunSidebarCopy({
        tables: Math.max(0, outputCount ?? 0),
        held: heldCount ?? matched.missing.length,
        heldQuestionLabel:
          heldQuestionLabel || matched.missingColumns[0]?.label || matched.missing[0] || undefined,
      })
    : null;
  const reportLine =
    contextLine ||
    (fromSources
      ? 'Sources · Update with a new wave'
      : deckLabel
        ? `Report · ${deckLabel}`
        : 'Report · Refresh with a new wave');
  const dialogTitle = fromSources ? 'Update with a new wave' : 'Refresh with a new wave';
  const stayNote = fromSources
    ? 'Wave 1 is kept as an older version you can switch back to'
    : 'The current deck and data stay as they are';
  const buildLabel = (() => {
    if (updateFinished) return 'Done';
    if (busy) return fromSources ? 'Updating…' : 'Building…';
    if (fromSources) {
      const n = Math.max(0, outputCount ?? 0);
      if (n > 0) return `Update and re-run ${n} output${n === 1 ? '' : 's'}`;
      return 'Update and re-run';
    }
    return 'Build new version';
  })();
  const matchStep = fromSources ? '2 · Match questions' : '2 · Check matches';

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent className="share-dialog deck-builder wave-refresh flow-modal">
        <div className="deck-builder-head flow-modal-head">
          <DialogHeader className="deck-builder-titles">
            <DialogDescription>{reportLine}</DialogDescription>
            <DialogTitle>{dialogTitle}</DialogTitle>
          </DialogHeader>
          <div className="wave-refresh-toolbar">
            <p className="flow-muted">{stayNote}</p>
            <div className="deck-builder-actions">
              <Button type="button" className="flow-btn" onClick={onClose}>
                Cancel
              </Button>
              <Button
                type="button"
                className="flow-btn primary"
                disabled={busy || (!hasNext && step === 'file')}
                onClick={() => (updateFinished ? onClose() : void build())}
              >
                {buildLabel}
              </Button>
            </div>
          </div>
        </div>
        <div className="wave-refresh-steps">
          <span className={hasNext ? 'wave-refresh-step done' : undefined}>{stepFile}</span>
          <span className={step === 'matches' ? 'wave-refresh-step active' : undefined}>
            {matchStep}
          </span>
          <span className={step === 'moved' ? 'wave-refresh-step active' : undefined}>
            3 · Review what moved
          </span>
        </div>
        <Input
          ref={fileInput}
          type="file"
          accept={ACCEPTED_UPLOAD_ACCEPT}
          className="sr-only"
          aria-label="Second wave file"
          onChange={event => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (!file || !onPickFile) return;
            void Promise.resolve(onPickFile(file)).then(() => setStep('matches'));
          }}
        />
        {step === 'file' ? (
          <div className="wave-refresh-file">
            <p>Second wave</p>
            <p className="flow-muted">
              Choose the updated file. Questions are matched by name, then by label. The current
              deck stays as it is.
            </p>
            <Button
              type="button"
              className="flow-btn"
              disabled={choosingFile || !onPickFile}
              onClick={() => fileInput.current?.click()}
            >
              {choosingFile ? 'Reading file…' : 'Choose file'}
            </Button>
          </div>
        ) : null}
        {step === 'matches' ? (
          <div className="wave-refresh-body flow-modal-body">
            <div className="wave-refresh-matches">
              <div className="wave-refresh-counts">
                <div className="wave-refresh-count">
                  <strong className="wave-refresh-count-ok">{matched.byName.length}</strong>
                  <span>questions matched by name</span>
                </div>
                <div className="wave-refresh-count">
                  <strong>{matched.byLabel.length}</strong>
                  <span>matched by label · check these</span>
                </div>
                <div className="wave-refresh-count">
                  <strong className="wave-refresh-count-warn">{matched.missing.length}</strong>
                  <span>not found · slide affected</span>
                </div>
              </div>
              {needsLook ? (
                <div className="wave-refresh-needs-head">
                  <p className="wave-refresh-needs">Needs a look</p>
                  {difference?.text && difference.n_changes ? (
                    <Button
                      type="button"
                      className="flow-btn"
                      onClick={() => void copyDifferences()}
                    >
                      {copied ? 'Copied' : 'Copy what changed'}
                    </Button>
                  ) : null}
                </div>
              ) : (
                <p className="flow-muted">Every question matched by name.</p>
              )}
              {matched.missingColumns.map(column => {
                const label = column.label.trim() || column.name;
                const isDropped = dropped[column.name] === true;
                const chosen = picked[column.name];
                return (
                  <div key={column.name} className="wave-refresh-row wave-refresh-row-missing">
                    <div className="wave-refresh-row-main">
                      <div className="wave-refresh-row-title">
                        <span>{label}</span>
                        <span
                          className={chosen ? 'wave-refresh-pill ok' : 'wave-refresh-pill warn'}
                        >
                          {chosen ? 'Picked' : isDropped ? 'Dropped' : 'Not found'}
                        </span>
                      </div>
                      <p className="flow-muted">
                        No question in the new file has this name or a close label.
                      </p>
                    </div>
                    <div className="wave-refresh-pick">
                      {pickerFor(column.name, label)}
                      <Button
                        type="button"
                        className="flow-btn"
                        aria-pressed={isDropped}
                        onClick={() => {
                          setDropped(current => ({ ...current, [column.name]: !isDropped }));
                          if (!isDropped) setPicked(current => ({ ...current, [column.name]: '' }));
                        }}
                      >
                        {isDropped ? 'Slide dropped' : 'Drop slide'}
                      </Button>
                    </div>
                  </div>
                );
              })}
              {brokenRows.map(row => (
                <div
                  key={`broken-${row.label}`}
                  className="wave-refresh-row wave-refresh-row-missing"
                >
                  <div className="wave-refresh-row-main">
                    <div className="wave-refresh-row-title">
                      <span>{row.label}</span>
                      <span className="wave-refresh-pill warn">May be wrong</span>
                    </div>
                    <p className="flow-muted">{row.message}</p>
                  </div>
                </div>
              ))}
              {nameMatchedBandRows.map(row => (
                <div key={`bands-${row.label}`} className="wave-refresh-row">
                  <div className="wave-refresh-row-main">
                    <p>
                      <strong>{row.label}</strong>
                    </p>
                    <p className="wave-refresh-warn-line">{row.note}</p>
                  </div>
                </div>
              ))}
              {matched.byLabel.map(item => {
                const prior = previousByName.get(item.previous);
                const priorLabel = prior?.label || item.previous;
                const keep = kept[item.previous] !== false;
                const chosen = picked[item.previous];
                const chosenLabel = chosen
                  ? next.find(column => column.name === chosen)?.label || chosen
                  : '';
                return (
                  <div
                    key={item.previous}
                    className={
                      keep ? 'wave-refresh-row' : 'wave-refresh-row wave-refresh-row-change'
                    }
                  >
                    <div className="wave-refresh-row-main">
                      <p>
                        {priorLabel} → <strong>{keep ? item.label : chosenLabel || '…'}</strong>
                      </p>
                      {keep && answerBandsNote(difference, priorLabel, item.label) ? (
                        <p className="wave-refresh-warn-line">
                          Matched by label · {answerBandsNote(difference, priorLabel, item.label)}
                        </p>
                      ) : (
                        <p className="flow-muted">
                          {keep
                            ? 'Matched by label'
                            : chosen
                              ? 'Picked by hand'
                              : 'Pick the question to use instead, or leave it out'}
                        </p>
                      )}
                      {keep ? null : (
                        <div className="wave-refresh-pick">
                          {pickerFor(item.previous, priorLabel)}
                        </div>
                      )}
                    </div>
                    <div className="wave-refresh-keep">
                      <Button
                        type="button"
                        className={keep ? 'flow-btn wave-refresh-keep-on' : 'flow-btn'}
                        aria-pressed={keep}
                        onClick={() => setKept(current => ({ ...current, [item.previous]: true }))}
                      >
                        Keep
                      </Button>
                      <Button
                        type="button"
                        className={!keep ? 'flow-btn wave-refresh-keep-on' : 'flow-btn'}
                        aria-pressed={!keep}
                        onClick={() => setKept(current => ({ ...current, [item.previous]: false }))}
                      >
                        Change
                      </Button>
                    </div>
                  </div>
                );
              })}
              {audienceLabel ? (
                <div className="wave-refresh-audience">
                  <span>Audience &quot;{audienceLabel}&quot; carries over</span>
                  <span className="wave-refresh-audience-ok">
                    {audienceCarryNote || 'All conditions matched'}
                  </span>
                </div>
              ) : null}
            </div>
            <aside className="wave-refresh-movers">
              {fromSources && rerunCopy ? (
                <div className="wave-refresh-reruns" data-testid="wave-refresh-reruns">
                  <div>
                    <p className="wave-refresh-reruns-title">{rerunCopy.title}</p>
                    <p className="flow-muted">{rerunCopy.subtitle}</p>
                  </div>
                  <div className="wave-refresh-reruns-rows">
                    {rerunCopy.rows.map(row => (
                      <div
                        key={row.label}
                        className={
                          row.warn ? 'wave-refresh-reruns-row warn' : 'wave-refresh-reruns-row'
                        }
                      >
                        <span>{row.label}</span>
                        <span>{row.value}</span>
                      </div>
                    ))}
                  </div>
                  <p className="flow-muted wave-refresh-movers-note">{rerunCopy.footer}</p>
                </div>
              ) : null}
              <div>
                <p className="wave-refresh-movers-title">Biggest movers since the previous wave</p>
                <p className="flow-muted">
                  {audienceLabel
                    ? `${audienceLabel} · preview from matched questions`
                    : 'Preview from matched questions'}
                </p>
              </div>
              {shownMovers.length ? (
                shownMovers.slice(0, 6).map(mover => (
                  <div key={moverKey(mover)} className="wave-refresh-mover">
                    <div className="wave-refresh-mover-head">
                      <span>{moverTitle(mover)}</span>
                      <strong
                        className={
                          mover.significant
                            ? mover.change > 0
                              ? 'wave-refresh-count-ok'
                              : 'wave-refresh-count-warn'
                            : undefined
                        }
                      >
                        {formatMoverChange(mover.change)}
                      </strong>
                    </div>
                    <p className="flow-muted">{formatMoverDetail(mover)}</p>
                  </div>
                ))
              ) : (
                <p className="flow-muted">
                  Movers appear once both waves have figures for the matched questions.
                </p>
              )}
              {!fromSources ? (
                <p className="flow-muted wave-refresh-movers-note">
                  The new deck keeps the slide order and template. This summary is added as the last
                  slide.
                </p>
              ) : null}
            </aside>
          </div>
        ) : null}
        {step === 'moved' ? (
          <div className="wave-refresh-review">
            {updateFinished ? (
              <p className="wave-refresh-movers-title">The update has finished.</p>
            ) : null}
            <p className="wave-refresh-movers-title">Biggest movers since the previous wave</p>
            {shownMovers.length ? (
              <ul className="wave-refresh-review-list">
                {shownMovers.slice(0, 10).map(mover => (
                  <li key={moverKey(mover)}>
                    <strong>{moverTitle(mover)}</strong> {formatMoverChange(mover.change)} ·{' '}
                    {formatMoverDetail(mover)}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="flow-muted">No figure moved yet, or bases are still loading.</p>
            )}
            <p className="flow-muted">{waveReviewFooter(fromSources ? 'sources' : 'report')}</p>
            {weightNote ? (
              <p className="flow-muted" data-testid="wave-weight-efficiency">
                {weightNote}
              </p>
            ) : null}
          </div>
        ) : null}
        {progress ? <p className="flow-muted wave-refresh-progress">{progress}</p> : null}
        {error ? <p className="flow-error wave-refresh-error">{error}</p> : null}
        {step === 'file' ? null : (
          <div className="wave-refresh-foot">
            {step === 'matches' ? (
              <Button type="button" className="flow-btn" onClick={() => setStep('moved')}>
                Review what moved
              </Button>
            ) : null}
            {step === 'moved' ? (
              <Button type="button" className="flow-btn" onClick={() => setStep('matches')}>
                Back to matches
              </Button>
            ) : null}
            <Button
              type="button"
              className="flow-btn"
              disabled={choosingFile}
              onClick={() => fileInput.current?.click()}
            >
              {fileName ? 'Change file' : 'Choose file'}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
