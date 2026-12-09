'use client';

import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { ChoiceSelect } from '@/components/ui/select';
import { flowJson } from '@/lib/flow-api';
import {
  VERBATIM_SEARCH_MODES,
  verbatimQueryBody,
  type VerbatimRow,
  type VerbatimSearchMode,
} from '@/lib/coding-verbatims';
import './coding-verbatims-toolbar.css';

type ColumnOption = { name: string; label: string };

/**
 * Filter / search / group toolbar for the coding review list (Paper TEN-148).
 * Fits into the existing Review uncoded answers screen — not a new page.
 */
export function CodingVerbatimsToolbar({
  datasetId,
  textColumn,
  themeColumn,
  themeOptions,
  filterColumns,
  onRows,
}: {
  datasetId: string;
  textColumn: string;
  themeColumn?: string;
  themeOptions: { id: string; label: string }[];
  filterColumns: ColumnOption[];
  onRows: (rows: VerbatimRow[] | null, note: string) => void;
}) {
  const [theme, setTheme] = useState('');
  const [filterColumn, setFilterColumn] = useState('');
  const [filterValue, setFilterValue] = useState('');
  const [search, setSearch] = useState('');
  const [searchMode, setSearchMode] = useState<VerbatimSearchMode>('contains');
  const [groupSimilar, setGroupSimilar] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const filterChoices = useMemo(
    () => [
      { value: '', label: 'Any question' },
      ...filterColumns.map(column => ({
        value: column.name,
        label: column.label || column.name,
      })),
    ],
    [filterColumns]
  );

  async function run() {
    setBusy(true);
    setError('');
    try {
      const body = verbatimQueryBody({
        textColumn,
        themeColumn,
        theme: theme || undefined,
        rowFilters:
          filterColumn && filterValue.trim()
            ? [{ column: filterColumn, op: '=', value: filterValue.trim() }]
            : [],
        search: search.trim() || undefined,
        searchMode,
        groupSimilar,
        limit: 5000,
      });
      const result = await flowJson<{
        rows?: VerbatimRow[];
        n_matched?: number;
        groups?: { representative?: string; n?: number }[];
      }>(`/datasets/${datasetId}/open-end/verbatims`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      const rows = Array.isArray(result.rows) ? result.rows : [];
      const matched = Number(result.n_matched || rows.length);
      let note = `${matched.toLocaleString()} answers`;
      if (groupSimilar && Array.isArray(result.groups) && result.groups.length) {
        note += ` · ${result.groups.length} similar groups`;
      }
      onRows(rows, note);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not filter answers');
      onRows(null, '');
    } finally {
      setBusy(false);
    }
  }

  function clear() {
    setTheme('');
    setFilterColumn('');
    setFilterValue('');
    setSearch('');
    setSearchMode('contains');
    setGroupSimilar(false);
    setError('');
    onRows(null, '');
  }

  return (
    <div className="cvt" aria-label="Filter verbatims">
      <div className="cvt-row">
        <ChoiceSelect
          className="cvt-select"
          aria-label="Filter by theme"
          value={theme}
          onValueChange={setTheme}
          options={[
            { value: '', label: 'Any theme' },
            ...themeOptions.map(option => ({ value: option.id, label: option.label })),
          ]}
        />
        <ChoiceSelect
          className="cvt-select"
          aria-label="Filter by question"
          value={filterColumn}
          onValueChange={setFilterColumn}
          options={filterChoices}
        />
        <Input
          className="cvt-input"
          aria-label="Filter value"
          placeholder="e.g. North"
          value={filterValue}
          disabled={!filterColumn}
          onChange={event => setFilterValue(event.target.value)}
        />
      </div>
      <div className="cvt-row">
        <Input
          className="cvt-input cvt-search"
          aria-label="Search answers"
          placeholder="Search answers"
          value={search}
          onChange={event => setSearch(event.target.value)}
        />
        <ChoiceSelect
          className="cvt-select cvt-mode"
          aria-label="Search mode"
          value={searchMode}
          onValueChange={value => setSearchMode(value as VerbatimSearchMode)}
          options={VERBATIM_SEARCH_MODES.map(mode => ({ value: mode.id, label: mode.label }))}
        />
        <label className="cvt-group">
          <Checkbox
            checked={groupSimilar}
            onCheckedChange={checked => setGroupSimilar(checked === true)}
            aria-label="Group similar"
          />
          Group similar
        </label>
        <Button type="button" className="cvt-btn" disabled={busy} onClick={() => void run()}>
          {busy ? 'Filtering…' : 'Apply'}
        </Button>
        <Button type="button" className="cvt-btn" disabled={busy} onClick={clear}>
          Clear
        </Button>
      </div>
      {error ? <p className="cvt-error">{error}</p> : null}
    </div>
  );
}
