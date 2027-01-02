'use client';

import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';

export type StandoutStatItem = {
  theme?: string;
  audience_percent?: number;
  index?: number;
  subject?: string;
  percent_label?: string;
  index_phrase?: string;
  line?: string;
  low_base?: boolean;
  significant?: boolean;
  stub_label?: string;
  row_label?: string;
  /** Share in the comparison base (same weight as the audience share). */
  base_percent?: number;
  /** Respondents in the audience who answered this question. */
  audience_n?: number;
};

export type StandoutThemeGroup = {
  theme: string;
  stats: StandoutStatItem[];
};

export type StandoutPanelData = {
  themes: StandoutThemeGroup[];
  lead?: string;
  audience_label?: string;
  audience_definition?: string;
  audience_n?: number;
  audience_people?: number;
  audience_matched?: boolean;
  comparison_label?: string;
  audience_filter?: Record<string, unknown>;
  comparison_filter?: Record<string, unknown>;
  topic?: string;
  weight_phrase?: string;
  n_stats?: number;
  n_above_average?: number;
  low_base_mark?: number;
  min_base?: number;
};

/** True when the comparison is the file / rest — keep Paper 14a's "the average". */
export function standoutUsesAverageNoun(comparison: string | undefined | null): boolean {
  const folded = String(comparison || '')
    .trim()
    .toLowerCase()
    .replace(/'/g, "'")
    .replace(/\s+/g, ' ');
  if (!folded) return true;
  if (
    folded === 'total' ||
    folded === 'the average' ||
    folded === 'average' ||
    folded === 'all respondents' ||
    folded === 'rest of the sample' ||
    folded === 'rest of sample'
  ) {
    return true;
  }
  if (
    /^(?:everyone|everybody|all(?:\s+the)?\s+respondents?)(?:\s+in\s+the\s+(?:file|sample|survey|data|dataset))?$/.test(
      folded
    )
  ) {
    return true;
  }
  if (
    /\b(?:rest of the (?:sample|file|respondents|market|population|panel)|everyone else|everybody else|all others)\b/.test(
      folded
    )
  ) {
    return true;
  }
  if (
    /\b(?:vs|versus)\.?\s+all(?:\s*$|\s+(?:respondents|markets|countries|regions|data|samples?|file|survey|others?)\b)/.test(
      folded
    )
  ) {
    return true;
  }
  return (
    folded.includes('all respondents') ||
    folded.includes('all markets') ||
    folded.includes('full sample') ||
    folded.includes('universe') ||
    folded.includes('global total')
  );
}

/** Format index as Paper 14a "2.7× the average", or "7.1× French adults" for a named base. */
export function formatStandoutIndexPhrase(
  index: number | undefined,
  comparisonLabel: string = '',
  fallback = ''
): string {
  if (typeof index !== 'number' || !Number.isFinite(index) || index <= 0) {
    return fallback;
  }
  const multiple = Math.abs(index / 100);
  const text =
    Math.abs(multiple - Math.round(multiple)) < 0.05
      ? `${Math.round(multiple)}`
      : multiple.toFixed(1);
  const noun =
    comparisonLabel.trim() && !standoutUsesAverageNoun(comparisonLabel)
      ? comparisonLabel.trim().replace(/\s+/g, ' ')
      : 'the average';
  return `${text}× ${noun}`;
}

function percentLabel(stat: StandoutStatItem): string {
  if (stat.percent_label && String(stat.percent_label).trim()) {
    return String(stat.percent_label).trim();
  }
  if (typeof stat.audience_percent === 'number' && Number.isFinite(stat.audience_percent)) {
    return `${Math.round(stat.audience_percent)}%`;
  }
  return '';
}

function subjectLine(stat: StandoutStatItem): string {
  const subject = String(stat.subject || '').trim();
  if (subject) return subject;
  const line = String(stat.line || '').trim();
  if (!line) return String(stat.row_label || stat.stub_label || '').trim();
  // Strip leading share / percent and trailing index from the plain line.
  return line
    .replace(/^(?:Half|A quarter|A third|Two thirds|Three quarters|\d+%)\s+/i, '')
    .replace(/\s*\(\d+%\)\s*,\s*[\d.]+x\s+.+$/i, '')
    .replace(/,\s*[\d.]+x\s+.+$/i, '')
    .trim();
}

function indexLine(stat: StandoutStatItem, comparisonLabel?: string): string {
  const phrase = String(stat.index_phrase || '').trim();
  if (phrase) {
    // Engine stamps "2.7x the average" or "7.1x French adults"; Paper shows ×.
    return phrase.replace(/(\d+(?:\.\d+)?)x\b/gi, '$1×');
  }
  return formatStandoutIndexPhrase(stat.index, '', comparisonLabel);
}

/** "6.7×" for the ranked list's Index column (index 100 = the comparison base). */
export function formatStandoutIndexMultiple(index: number | undefined): string {
  if (typeof index !== 'number' || !Number.isFinite(index) || index <= 0) return '–';
  const multiple = index / 100;
  const text =
    Math.abs(multiple - Math.round(multiple)) < 0.05
      ? `${Math.round(multiple)}`
      : multiple.toFixed(1);
  return `${text}×`;
}

/** Share for a table cell: one decimal under 10%, none above. */
export function formatStandoutShare(value: number | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '–';
  const text = value < 10 ? value.toFixed(1).replace(/\.0$/, '') : String(Math.round(value));
  return `${text}%`;
}

/** Column heading for the comparison base ("Rest of the sample", "All respondents"). */
export function standoutBaseHeading(comparison: string | undefined): string {
  const text = String(comparison || '')
    .trim()
    .replace(/\s+/g, ' ');
  if (!text || text.toLowerCase() === 'total') return 'All respondents';
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export type StandoutRankedRow = StandoutStatItem & { theme: string };

/** Every kept stat in one list, strongest index first (Paper TEN-269 ranked list). */
export function standoutRankedRows(themes: StandoutThemeGroup[] | undefined): StandoutRankedRow[] {
  const rows: StandoutRankedRow[] = [];
  for (const group of themes || []) {
    for (const stat of group?.stats || []) {
      rows.push({ ...stat, theme: group.theme });
    }
  }
  return rows
    .map((row, order) => ({ row, order }))
    .sort((a, b) => {
      const byIndex = (b.row.index ?? 0) - (a.row.index ?? 0);
      if (byIndex !== 0) return byIndex;
      const byShare = (b.row.audience_percent ?? 0) - (a.row.audience_percent ?? 0);
      return byShare !== 0 ? byShare : a.order - b.order;
    })
    .map(item => item.row);
}

function formatPeopleShort(people: number | undefined): string {
  if (typeof people !== 'number' || !Number.isFinite(people) || people <= 0) return '';
  if (people >= 1_000_000) {
    const shown = (people / 1_000_000).toFixed(1).replace(/\.0$/, '');
    return `${shown}m`;
  }
  if (people >= 1_000) {
    const shown = (people / 1_000).toFixed(1).replace(/\.0$/, '');
    return `${shown}k`;
  }
  return people.toLocaleString('en-GB');
}

function metaLine(panel: StandoutPanelData): string {
  const audience = (panel.audience_label || 'Audience').trim();
  const comparison = (panel.comparison_label || 'all respondents').trim();
  const vs =
    comparison.toLowerCase() === 'total' || comparison.toLowerCase() === 'all respondents'
      ? 'all respondents'
      : comparison;
  const bits: string[] = [];
  if (panel.audience_matched) {
    const definition = String(panel.audience_definition || audience).trim();
    bits.push(`Using your saved audience ${definition}`);
  }
  bits.push(`${audience} vs ${vs}`);
  if (typeof panel.audience_n === 'number' && Number.isFinite(panel.audience_n)) {
    const people = formatPeopleShort(panel.audience_people);
    bits.push(
      people
        ? `n = ${panel.audience_n.toLocaleString('en-GB')} (${people})`
        : `n = ${panel.audience_n.toLocaleString('en-GB')}`
    );
  }
  const weight = String(panel.weight_phrase || '')
    .replace(/\.$/, '')
    .trim();
  if (weight) bits.push(weight);
  return bits.join(' · ');
}

/** Paper 14a · themed standout stats answer in chat. */
export function StandoutStatsPanel({
  panel,
  onAddProfileSlide,
  onCompare,
  compareAudienceLabel,
}: {
  panel: StandoutPanelData;
  onAddProfileSlide?: () => void;
  onCompare?: () => void;
  /** When set, the compare chip names that audience (Paper 14a "Compare with …"). */
  compareAudienceLabel?: string;
}) {
  const [showAll, setShowAll] = useState(false);
  // Ranked list (Paper TEN-269) is the default; "Group by theme" is the Paper 14a layout.
  const [grouped, setGrouped] = useState(false);
  const ranked = useMemo(() => standoutRankedRows(panel.themes), [panel.themes]);
  const themes = useMemo(() => {
    const groups = (panel.themes || []).filter(
      group => group && Array.isArray(group.stats) && group.stats.length
    );
    if (showAll) return groups;
    // Default card: up to 3 themes, a few stats each (matches the artboard density).
    return groups.slice(0, 3).map(group => ({
      ...group,
      stats: group.stats.slice(0, 3),
    }));
  }, [panel.themes, showAll]);
  const above = panel.n_above_average ?? panel.n_stats ?? 0;
  const lowMark = panel.low_base_mark ?? 100;
  const minBase = panel.min_base ?? 50;
  const rules =
    `Only answers significantly above the average at 95% are shown, ranked by index within each theme. ` +
    `Themes come from the questionnaire. Items in a set use the item label, never the question stem. ` +
    `Answers with an audience base under ${minBase} are dropped; under ${lowMark} marked “low base”.`;

  if (!themes.length) return null;

  const baseHeading = standoutBaseHeading(panel.comparison_label);
  const rankedRules =
    `Only answers significantly above ${baseHeading.toLowerCase()} at 95% are shown, ranked by index ` +
    `(index 100 = ${baseHeading.toLowerCase()}). The base is the audience's own n for that question; ` +
    `under ${lowMark} is marked “low base”.`;

  return (
    <div className="standout-stats-panel" data-testid="standout-stats-panel">
      {!grouped ? (
        <div className="standout-stats-ranked" data-testid="standout-stats-ranked" role="table">
          <div className="standout-stats-ranked-row standout-stats-ranked-head" role="row">
            <span role="columnheader">#</span>
            <span role="columnheader">Stat</span>
            <span role="columnheader" className="standout-stats-ranked-num">
              Audience
            </span>
            <span role="columnheader" className="standout-stats-ranked-num">
              {baseHeading}
            </span>
            <span role="columnheader" className="standout-stats-ranked-num">
              Index
            </span>
            <span role="columnheader" className="standout-stats-ranked-num">
              Base (n)
            </span>
          </div>
          {ranked.map((stat, position) => {
            const subject = subjectLine(stat);
            return (
              <div
                key={`${position}-${subject}`}
                className="standout-stats-ranked-row"
                role="row"
                data-testid="standout-stats-ranked-row"
              >
                <span role="cell" className="standout-stats-ranked-rank">
                  {position + 1}
                </span>
                <span role="cell" className="standout-stats-ranked-stat">
                  <span className="standout-stats-ranked-subject">{subject}</span>
                  <span className="standout-stats-ranked-theme">{stat.theme}</span>
                </span>
                <span role="cell" className="standout-stats-ranked-num standout-stats-ranked-pct">
                  {formatStandoutShare(stat.audience_percent)}
                </span>
                <span role="cell" className="standout-stats-ranked-num">
                  {formatStandoutShare(stat.base_percent)}
                </span>
                <span role="cell" className="standout-stats-ranked-num standout-stats-index">
                  {formatStandoutIndexMultiple(stat.index)}
                </span>
                <span role="cell" className="standout-stats-ranked-num">
                  {typeof stat.audience_n === 'number'
                    ? stat.audience_n.toLocaleString('en-GB')
                    : '–'}
                  {stat.low_base ? (
                    <span className="standout-stats-low-base"> low base</span>
                  ) : null}
                </span>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="standout-stats-themes">
          {themes.map(group => (
            <div key={group.theme} className="standout-stats-theme">
              <h3 className="standout-stats-theme-title">{group.theme}</h3>
              <div className="standout-stats-list">
                {group.stats.map((stat, index) => {
                  const pct = percentLabel(stat);
                  const subject = subjectLine(stat);
                  const lift = indexLine(stat, panel.comparison_label);
                  return (
                    <div
                      key={`${group.theme}-${pct}-${subject}-${index}`}
                      className="standout-stats-item"
                    >
                      {pct ? <div className="standout-stats-percent">{pct}</div> : null}
                      {subject ? <div className="standout-stats-subject">{subject}</div> : null}
                      {lift ? <div className="standout-stats-index">{lift}</div> : null}
                      {stat.low_base ? (
                        <div className="standout-stats-low-base">low base</div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="standout-stats-footer">
        <p className="standout-stats-rules">{grouped ? rules : rankedRules}</p>
        <div className="standout-stats-actions">
          <Button
            type="button"
            className="flow-btn standout-stats-action"
            data-testid="standout-send-to-profile-slide"
            onClick={() => onAddProfileSlide?.()}
            disabled={!onAddProfileSlide}
          >
            Send to profile slide
          </Button>
          <Button
            type="button"
            className="flow-btn standout-stats-action"
            onClick={() => setGrouped(open => !open)}
          >
            {grouped ? 'Show ranked list' : 'Group by theme'}
          </Button>
          {grouped ? (
            <Button
              type="button"
              className="flow-btn standout-stats-action"
              onClick={() => setShowAll(open => !open)}
            >
              {showAll
                ? 'Show top standouts'
                : `Show all ${above > 0 ? above : ''} above average`.replace(/\s+/g, ' ').trim()}
            </Button>
          ) : null}
          <Button
            type="button"
            className="flow-btn standout-stats-action"
            onClick={() => onCompare?.()}
            disabled={!onCompare}
          >
            {standoutCompareActionLabel(compareAudienceLabel)}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function standoutMetaLine(panel: StandoutPanelData): string {
  return metaLine(panel);
}

/** Audience label for follow-up prompts — never empty, never a code. */
export function standoutAudienceForFollowUp(panel: StandoutPanelData | undefined | null): string {
  const fromPanel = String(panel?.audience_label || panel?.audience_definition || '')
    .trim()
    .replace(/\s+/g, ' ');
  return fromPanel || 'this audience';
}

/**
 * Paper 14a / TEN-269 C6 "Send to profile slide" → chat follow-up fallback.
 * Primary path posts the typed standout card to ``/standout/profile-slide``.
 * This prompt is only used when that API call fails.
 */
export function standoutAddProfileSlidePrompt(audienceLabel: string): string {
  const audience = String(audienceLabel || '').trim() || 'this audience';
  return `Send a profile slide for ${audience} to the deck, using the standout stats we just found.`;
}

/** Typed body for POST /datasets/{id}/standout/profile-slide (never chat text). */
export function standoutProfileSlideRequestBody(
  panel: StandoutPanelData,
  audienceFallback = 'this audience'
): { standout: Record<string, unknown> } {
  const audience =
    String(panel.audience_label || panel.audience_definition || audienceFallback)
      .trim()
      .replace(/\s+/g, ' ') || audienceFallback;
  return {
    standout: {
      themes: panel.themes,
      stats: (panel.themes || []).flatMap(group =>
        (group.stats || []).map(stat => ({ ...stat, theme: group.theme }))
      ),
      audience_label: audience,
      audience_definition: panel.audience_definition,
      audience_n: panel.audience_n,
      audience_people: panel.audience_people,
      comparison_label: panel.comparison_label,
      weight_phrase: panel.weight_phrase,
      ok: true,
    },
  };
}

/**
 * Paper 14a compare action → chat follow-up. When another audience label is
 * known (e.g. a saved audience), name it; otherwise ask the person to pick one.
 */
export function standoutComparePrompt(audienceLabel: string, compareWith?: string): string {
  const audience = String(audienceLabel || '').trim() || 'this audience';
  const other = String(compareWith || '')
    .trim()
    .replace(/\s+/g, ' ');
  if (other) {
    return `Compare ${audience} with ${other}: show standout stats for both and the biggest differences.`;
  }
  return `Compare ${audience} with another audience: ask which audience to use, then show standout stats for both and the biggest differences.`;
}

/** Typed standout body for Compare. The card's audience and the saved comparison. */
export function standoutCompareRequestBody(
  panel: StandoutPanelData,
  saved: { label?: string; name?: string; filter?: Record<string, unknown> } | null | undefined
): Record<string, unknown> | null {
  const audience = panel.audience_filter;
  const comparison = saved?.filter;
  const label = String(saved?.label || saved?.name || '')
    .trim()
    .replace(/\s+/g, ' ');
  if (
    !audience ||
    typeof audience !== 'object' ||
    !comparison ||
    typeof comparison !== 'object' ||
    !label
  ) {
    return null;
  }
  const body: Record<string, unknown> = {
    audience_filter: audience,
    audience_label: standoutAudienceForFollowUp(panel),
    comparison_filter: comparison,
    comparison_label: label,
  };
  const topic = String(panel.topic || '').trim();
  if (topic) body.topic = topic;
  return body;
}

/** Button label matching Paper 14a ("Compare with UK HNW" when named). */
export function standoutCompareActionLabel(compareWith?: string): string {
  const other = String(compareWith || '')
    .trim()
    .replace(/\s+/g, ' ');
  return other ? `Compare with ${other}` : 'Compare with another audience';
}

/**
 * Pick a contrasting saved-audience label for the compare chip. Skips the
 * current standout audience (by label or definition stem).
 */
export function pickStandoutCompareAudience(
  currentAudience: string,
  savedLabels: string[]
): string {
  const current = String(currentAudience || '')
    .trim()
    .toLowerCase();
  for (const raw of savedLabels) {
    const label = String(raw || '')
      .trim()
      .replace(/\s+/g, ' ');
    if (!label) continue;
    const key = label.toLowerCase();
    if (current && (key === current || current.includes(key) || key.includes(current))) {
      continue;
    }
    return label;
  }
  return '';
}
