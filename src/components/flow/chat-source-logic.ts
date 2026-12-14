/**
 * Chat source picker on a stacked / joined file (TEN-257 C2).
 * Selection becomes `source_scope` on the v2 agent-loop body so every analysis
 * the turn runs is limited to the picked sources (or split side by side).
 */
import {
  activeSources,
  findSourceColumn,
  sourceChips,
  sourceCaption,
  type SourceChip,
  type SourceColumnInfo,
} from './source-strip-logic';
import type { ColumnValues, FlowFilter } from './filters-panel-logic';

export { findSourceColumn, sourceChips, sourceCaption };
export type { SourceChip, SourceColumnInfo };

/** What the chat composer sends as `source_scope` (API snake_case). */
export type ChatSourceScope = {
  column: string;
  values: string[];
  side_by_side: boolean;
};

/** Local UI state for the chat strip. Empty values = all sources. */
export type ChatSourceSelection = {
  values: string[];
  sideBySide: boolean;
};

export const EMPTY_CHAT_SOURCE: ChatSourceSelection = { values: [], sideBySide: false };

/** Filters shape reused by the strip helpers (is_any_of on the source column). */
export function selectionAsFilters(column: string, selection: ChatSourceSelection): FlowFilter[] {
  if (!selection.values.length) return [];
  return [{ column, op: 'is_any_of', values: selection.values }];
}

export function toggleChatSource(
  selection: ChatSourceSelection,
  column: string,
  value: string
): ChatSourceSelection {
  const next = activeSources(selectionAsFilters(column, selection), column);
  const values = next.includes(value) ? next.filter(item => item !== value) : [...next, value];
  return { ...selection, values };
}

export function clearChatSources(selection: ChatSourceSelection): ChatSourceSelection {
  return { ...selection, values: [] };
}

export function toggleChatSideBySide(selection: ChatSourceSelection): ChatSourceSelection {
  return { ...selection, sideBySide: !selection.sideBySide };
}

/**
 * Body field for the agent loop. Null when the person kept every source and did
 * not ask for side by side — the server treats that as "no picker".
 */
export function chatSourceScopePayload(
  column: string | null | undefined,
  selection: ChatSourceSelection
): ChatSourceScope | null {
  const name = String(column || '').trim();
  if (!name) return null;
  const values = selection.values.map(item => String(item).trim()).filter(Boolean);
  if (!values.length && !selection.sideBySide) return null;
  return {
    column: name,
    values,
    side_by_side: selection.sideBySide,
  };
}

/** One chip per source from column value counts; null until there are two+. */
export function chatSourceChips(
  info: ColumnValues | null | undefined,
  column: string,
  selection: ChatSourceSelection
): SourceChip[] | null {
  return sourceChips(info, selectionAsFilters(column, selection), column);
}
