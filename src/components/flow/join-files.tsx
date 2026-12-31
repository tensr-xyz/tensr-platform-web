'use client';

import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ChoiceSelect } from '@/components/ui/select';
import { datasetRowId } from '@/components/flow/survey-screens';
import { moveDatasetToProject } from '@/components/flow/move-dataset';
import { sourceVersionTitle, versionWhen, type SourceFile } from '@/components/flow/sources-screen';
import { flowJson } from '@/lib/flow-api';
import {
  mergeDatasets,
  suggestJoinKeys,
  type JoinKeySuggestion,
  type MergePreviewResult,
  type MergeReport,
} from '@/lib/dataset-data-ops';
import { duplicateKeysMultiplyRows } from '@/lib/merge-unmatched-report';
import { arrivedJoinCount } from '@/lib/join-preview-count';
import { pickObviousIdColumn } from '@/lib/obvious-id-column';
import { getStytchBearerForTensrApi } from '@/utils/auth';
import { showDatasetVersionUndoToast } from '@/lib/dataset-version-undo';
import './join-files.css';

type JoinColumn = {
  name: string;
  label?: string | null;
  column_kind?: string | null;
  role?: string | null;
  producing_operation?: string | null;
};

const JOIN_PREVIEW_EXAMPLE_CAP = 6;

export type JoinPreviewRow = {
  label: string;
  count: number | null;
  examples?: string[];
};

export type JoinPreviewSummary = {
  headline: string;
  subhead?: string;
  rows: JoinPreviewRow[];
  notes: string[];
};

/** Cap example IDs shown under an unmatched row (muted text in the preview table). */
export function joinPreviewExamples(
  keys: string[] | undefined,
  cap = JOIN_PREVIEW_EXAMPLE_CAP
): string[] {
  if (!keys?.length) return [];
  return keys.slice(0, Math.max(1, cap));
}

/**
 * Structured join preview for the Sources dialog: headline, a small matched/unmatched
 * count table, muted example IDs, then secondary notes (Paper TEN-253 matched counts).
 */
export function joinPreviewSummary(report: MergeReport): JoinPreviewSummary {
  const rows: JoinPreviewRow[] = [];
  const matched = arrivedJoinCount(report.matched_count);
  if (matched != null) rows.push({ label: 'Matched', count: matched });
  const resultRows = arrivedJoinCount(report.row_count);
  if (resultRows != null) rows.push({ label: 'Rows in the result', count: resultRows });
  const unmatchedLeft = arrivedJoinCount(report.unmatched_left_count);
  if (unmatchedLeft != null) {
    rows.push({
      label: 'Unmatched on this file',
      count: unmatchedLeft,
      examples: joinPreviewExamples(report.unmatched_left_keys),
    });
  }
  const unmatchedRight = arrivedJoinCount(report.unmatched_right_count);
  if (unmatchedRight != null) {
    rows.push({
      label: 'Unmatched on the other file',
      count: unmatchedRight,
      examples: joinPreviewExamples(report.unmatched_right_keys),
    });
  }

  const how = String(report.how || '').trim();
  const keyPairs = (report.key_map || [])
    .filter(pair => pair.left && pair.right && pair.left !== pair.right)
    .map(pair => `Key ${pair.left} matched ${pair.right}`);
  const subheadParts = [
    how ? `${how.charAt(0).toUpperCase()}${how.slice(1)} join` : '',
    ...keyPairs,
  ].filter(Boolean);

  const notes: string[] = [];
  if (report.rows_already_in_file) notes.push('These rows are already in this file');
  const leftDups = report.duplicate_key_count_left ?? 0;
  const rightDups = report.duplicate_key_count_right ?? 0;
  if (leftDups || rightDups) {
    notes.push(`Duplicate keys on this file: ${leftDups}`);
    notes.push(`Duplicate keys on the other file: ${rightDups}`);
    notes.push(
      duplicateKeysMultiplyRows(report)
        ? 'Duplicate keys multiply rows.'
        : 'Repeated IDs are only in this file, so no rows are added.'
    );
  }
  if ((report.columns_only_left || []).length) {
    notes.push(`Only on this file: ${report.columns_only_left!.join(', ')}`);
  }
  if ((report.columns_only_right || []).length) {
    notes.push(`Only on the other file: ${report.columns_only_right!.join(', ')}`);
  }
  // Differently named keys are already named in the subhead.
  if (report.source_wave_column) {
    notes.push(`Added ${report.source_wave_column} so each row keeps its source file.`);
  }
  for (const dup of report.duplicate_ids || []) {
    notes.push(`Duplicate ${dup.column} across waves: ${dup.count} (${dup.ids.join(', ')}).`);
  }
  for (const note of report.type_coercions || []) {
    notes.push(`${note.column}: ${note.detail}`);
  }
  for (const clash of report.label_conflicts || []) {
    if (
      clash.kind === 'same_code_different_label' &&
      clash.code != null &&
      clash.left_label != null &&
      clash.right_label != null
    ) {
      notes.push(
        `${clash.column} code ${clash.code} is "${clash.left_label}" here and "${clash.right_label}" in another file.`
      );
    } else if (clash.kind === 'code_missing' && clash.code != null) {
      notes.push(
        `${clash.column} code ${clash.code} is in one file's labels and missing from another.`
      );
    } else if (
      clash.kind === 'same_label_different_code' &&
      clash.label != null &&
      clash.left_code != null &&
      clash.right_code != null
    ) {
      notes.push(
        `${clash.column} label "${clash.label}" is code ${clash.left_code} here and code ${clash.right_code} in another file.`
      );
    }
  }

  return {
    headline: resultRows != null ? `${resultRows} rows in the result` : 'Join preview',
    subhead: subheadParts.length ? subheadParts.join(' · ') : undefined,
    rows,
    notes,
  };
}

/** Styled matched/unmatched summary inside the Join dialog (Paper TEN-253 C9). */
export function JoinMatchPreview({ report }: { report: MergeReport }) {
  const summary = joinPreviewSummary(report);
  return (
    <div className="sources-join-report" role="status">
      <div className="sources-join-report-head">
        <strong>{summary.headline}</strong>
        {summary.subhead ? <p className="sources-join-report-subhead">{summary.subhead}</p> : null}
      </div>
      <table className="sources-join-report-table">
        <thead>
          <tr>
            <th scope="col">Match</th>
            <th scope="col">Count</th>
          </tr>
        </thead>
        <tbody>
          {summary.rows.map(row => (
            <tr key={row.label}>
              <td>
                <span className="sources-join-report-label">{row.label}</span>
                {row.examples?.length ? (
                  <span className="sources-join-report-examples">
                    e.g. {row.examples.join(', ')}
                  </span>
                ) : null}
              </td>
              <td>{row.count == null ? '' : row.count.toLocaleString('en-GB')}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {summary.notes.length ? (
        <ul className="sources-join-report-notes">
          {summary.notes.map(note => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

type JoinHow = 'left' | 'inner';

function columnLabel(column: JoinColumn): string {
  const label = String(column.label || '').trim();
  return label || column.name;
}

/** "Respondent ID (id)": the label to read and the name that is matched. A bare name when unlabelled. */
export function columnDisplay(column: JoinColumn): string {
  const label = String(column.label || '').trim();
  return label && label !== column.name ? `${label} (${column.name})` : column.name;
}

function pairLabel(left: JoinColumn, right: JoinColumn): string {
  const a = columnDisplay(left);
  const b = columnDisplay(right);
  if (a === b) return a;
  // Same column name, one side unlabelled: the labelled side says it all.
  if (left.name === right.name) {
    if (a === left.name) return b;
    if (b === right.name) return a;
  }
  return `${a} ↔ ${b}`;
}

/**
 * Columns the two files share. Names are compared first (labels are only for reading); a column
 * left over on both sides is then paired when its label reads the same.
 */
export function sharedIdOptions(
  left: JoinColumn[],
  right: JoinColumn[]
): { leftName: string; rightName: string; label: string }[] {
  const nameKey = (column: JoinColumn) => column.name.trim().toLowerCase();
  const labelKey = (column: JoinColumn) =>
    String(column.label || '')
      .trim()
      .toLowerCase();
  const options: { leftName: string; rightName: string; label: string }[] = [];
  const usedLeft = new Set<string>();
  const usedRight = new Set<string>();

  const rightByName = new Map<string, JoinColumn>();
  for (const column of right) {
    const key = nameKey(column);
    if (key && !rightByName.has(key)) rightByName.set(key, column);
  }
  for (const column of left) {
    const match = rightByName.get(nameKey(column));
    if (!match || usedLeft.has(column.name) || usedRight.has(match.name)) continue;
    usedLeft.add(column.name);
    usedRight.add(match.name);
    options.push({ leftName: column.name, rightName: match.name, label: pairLabel(column, match) });
  }

  const rightByLabel = new Map<string, JoinColumn>();
  for (const column of right) {
    const key = labelKey(column);
    if (key && !usedRight.has(column.name) && !rightByLabel.has(key)) rightByLabel.set(key, column);
  }
  for (const column of left) {
    const key = labelKey(column);
    const match = key ? rightByLabel.get(key) : undefined;
    if (!match || usedLeft.has(column.name) || usedRight.has(match.name)) continue;
    usedLeft.add(column.name);
    usedRight.add(match.name);
    options.push({ leftName: column.name, rightName: match.name, label: pairLabel(column, match) });
  }
  return options;
}

export type JoinKeyOption = { leftName: string; rightName: string; label: string };

export function joinKeyValue(option: { leftName: string; rightName: string }): string {
  return `${option.leftName}\u0001${option.rightName}`;
}

/**
 * Every pair the ID picker offers: columns the files share, then columns with different names
 * that the server found to be different on every row and to hold the same values. Suggested
 * pairs come first, best first.
 */
export function joinKeyOptions(
  left: JoinColumn[],
  right: JoinColumn[],
  suggestions: JoinKeySuggestion[] = []
): JoinKeyOption[] {
  const options: JoinKeyOption[] = sharedIdOptions(left, right);
  const used = new Set(options.map(joinKeyValue));
  for (const pair of suggestions) {
    const a = left.find(column => column.name === pair.left);
    const b = right.find(column => column.name === pair.right);
    if (!a || !b) continue;
    const option = { leftName: a.name, rightName: b.name, label: pairLabel(a, b) };
    if (used.has(joinKeyValue(option))) continue;
    used.add(joinKeyValue(option));
    options.push(option);
  }
  const rank = new Map(
    suggestions.map((pair, index) => [
      joinKeyValue({ leftName: pair.left, rightName: pair.right }),
      index,
    ])
  );
  return options
    .map((option, index) => ({ option, index }))
    .sort((a, b) => {
      const ra = rank.get(joinKeyValue(a.option)) ?? Infinity;
      const rb = rank.get(joinKeyValue(b.option)) ?? Infinity;
      return ra === rb ? a.index - b.index : ra - rb;
    })
    .map(item => item.option);
}

/**
 * The pair the dialog starts on: the best suggestion that is also offered, i.e. a column that is
 * different on every row in both files and shares values. Never the first column in the list.
 * With no suggestions to go on (the check failed), only a column the API record
 * marks as an id qualifies. Returns null when nothing is marked, so the dialog
 * says so rather than guessing from the name.
 */
export function defaultJoinKey(
  options: JoinKeyOption[],
  suggestions: JoinKeySuggestion[] | null,
  columns: JoinColumn[] = []
): JoinKeyOption | null {
  if (suggestions) {
    for (const pair of suggestions) {
      const hit = options.find(
        option => option.leftName === pair.left && option.rightName === pair.right
      );
      if (hit) return hit;
    }
    return null;
  }
  const obvious = pickObviousIdColumn(columns);
  return options.find(option => option.leftName === obvious) || null;
}

/**
 * What a previewed join does with repeated IDs. 'multiplies' needs the user's say-so;
 * 'many_to_one' (repeats only in the first file) is allowed on purpose without a prompt.
 */
export function joinDuplicateGate(
  report: MergeReport | null
): 'none' | 'many_to_one' | 'multiplies' {
  if (!report) return 'none';
  const repeats = (report.duplicate_key_count_left ?? 0) + (report.duplicate_key_count_right ?? 0);
  if (!repeats) return 'none';
  return duplicateKeysMultiplyRows(report) ? 'multiplies' : 'many_to_one';
}

/** One distinct title per file for the pickers, so two versions of one upload never read alike. */
export function joinFileTitles(files: SourceFile[]): string[] {
  const titles = files.map(file => sourceVersionTitle(file));
  const count = (list: string[], title: string) => list.filter(t => t === title).length;
  const stamped = titles.map((title, index) => {
    if (count(titles, title) < 2) return title;
    const stamp = versionWhen(files[index].created_at || files[index].updated_at);
    return stamp && !title.includes(stamp) ? `${title} · ${stamp}` : title;
  });
  const seen = new Map<string, number>();
  return stamped.map(title => {
    if (count(stamped, title) < 2) return title;
    const n = (seen.get(title) || 0) + 1;
    seen.set(title, n);
    return n > 1 ? `${title} (${n})` : title;
  });
}

/** "Respondent ID, Age band, Region and 21 more": the labels a file offers, never the codes. */
export function joinColumnSummary(columns: JoinColumn[], shown = 3): string {
  const labels: string[] = [];
  const seen = new Set<string>();
  for (const column of columns) {
    const label = columnLabel(column);
    const key = label.toLowerCase();
    if (!label || seen.has(key)) continue;
    seen.add(key);
    labels.push(label);
  }
  if (!labels.length) return 'no columns';
  const head = labels.slice(0, shown);
  const rest = labels.length - head.length;
  if (rest <= 0) {
    return head.length > 1
      ? `${head.slice(0, -1).join(', ')} and ${head[head.length - 1]}`
      : head[0];
  }
  return `${head.join(', ')} and ${rest} more`;
}

/** Why the ID picker is empty, in words a person can act on. */
export function noSharedColumnHint(
  firstName: string,
  secondName: string,
  left: JoinColumn[],
  right: JoinColumn[]
): { title: string; detail: string; action: string } {
  return {
    title: 'No column is shared by both files',
    detail: `Columns are matched by name, then by label. ${firstName} has ${joinColumnSummary(left)}. ${secondName} has ${joinColumnSummary(right)}.`,
    action:
      'Pick the column that identifies each respondent in both files above, or rename one of them in Details so the names match.',
  };
}

/** A key picked by hand from each file when no column has the same name in both. */
export function manualJoinKey(
  left: JoinColumn[],
  right: JoinColumn[],
  leftName: string,
  rightName: string
): { leftName: string; rightName: string; label: string } | null {
  const a = left.find(column => column.name === leftName);
  const b = right.find(column => column.name === rightName);
  if (!a || !b) return null;
  return { leftName: a.name, rightName: b.name, label: pairLabel(a, b) };
}

/**
 * The two files the Join dialog starts on. The dialog can open before the file list has loaded,
 * so a missing or stale pick is replaced by the first listed file that isn't already the other side.
 */
export function defaultJoinPicks(
  ids: string[],
  left: string,
  right: string,
  preferredLeft?: string | null
): { left: string; right: string } {
  const nextLeft = ids.includes(left)
    ? left
    : ids.includes(preferredLeft || '')
      ? preferredLeft!
      : ids[0] || '';
  const nextRight =
    right && right !== nextLeft && ids.includes(right)
      ? right
      : ids.find(id => id !== nextLeft) || '';
  return { left: nextLeft, right: nextRight };
}

/**
 * The other file Join should open on: the first listed file that shares an ID
 * column with the open file. Empty when none of the loaded files share one.
 */
export function joinPartnerId(
  leftId: string,
  ids: string[],
  columnsById: Record<string, JoinColumn[]>
): string {
  const left = columnsById[leftId];
  if (!left?.length) return '';
  for (const id of ids) {
    if (!id || id === leftId) continue;
    const right = columnsById[id];
    if (!right?.length) continue;
    if (sharedIdOptions(left, right).length) return id;
  }
  return '';
}

export function JoinFiles({
  projectId,
  datasets,
  activeDatasetId,
  onChanged,
  onDone,
}: {
  projectId: string;
  datasets: SourceFile[];
  activeDatasetId?: string | null;
  onChanged: () => void;
  onDone: () => void;
}) {
  const files = datasets.filter(row => Boolean(datasetRowId(row)));
  const [leftId, setLeftId] = useState(activeDatasetId || (files[0] ? datasetRowId(files[0]) : ''));
  const [rightId, setRightId] = useState(files[1] ? datasetRowId(files[1]) : '');
  const [how, setHow] = useState<JoinHow>('left');
  const [keyName, setKeyName] = useState('');
  const [pairMode, setPairMode] = useState(false);
  const [keepRepeats, setKeepRepeats] = useState(false);
  const [suggestionsByPair, setSuggestionsByPair] = useState<
    Record<string, JoinKeySuggestion[] | 'failed'>
  >({});
  const [manualLeft, setManualLeft] = useState('');
  const [manualRight, setManualRight] = useState('');
  const [columnsById, setColumnsById] = useState<Record<string, JoinColumn[]>>({});
  const [report, setReport] = useState<MergeReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rightChosen, setRightChosen] = useState(false);

  const fileIdKey = files.map(file => datasetRowId(file)).join('|');
  useEffect(() => {
    const picks = defaultJoinPicks(
      fileIdKey ? fileIdKey.split('|') : [],
      leftId,
      rightId,
      activeDatasetId
    );
    if (picks.left !== leftId) setLeftId(picks.left);
    if (picks.right !== rightId) setRightId(picks.right);
    // leftId/rightId are the values being repaired; the file list is the trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fileIdKey]);

  const fileTitles = joinFileTitles(files);
  const fileOptions = files.map((file, index) => ({
    value: datasetRowId(file),
    label: fileTitles[index],
  }));

  useEffect(() => {
    const needed = files.map(file => datasetRowId(file)).filter(Boolean);
    const missing = needed.filter(id => !columnsById[id]);
    if (!missing.length) return;
    let cancelled = false;
    void Promise.all(
      missing.map(id =>
        flowJson<{ columns?: JoinColumn[] }>(`/datasets/${id}/metadata`).then(
          meta => [id, meta.columns || []] as const
        )
      )
    )
      .then(rows => {
        if (!cancelled) setColumnsById(current => ({ ...current, ...Object.fromEntries(rows) }));
      })
      .catch(err => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'The columns did not load.');
      });
    return () => {
      cancelled = true;
    };
    // fileIdKey covers the listed files; columnsById only grows.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fileIdKey, columnsById]);

  useEffect(() => {
    if (rightChosen || !leftId) return;
    const ids = fileIdKey ? fileIdKey.split('|') : [];
    if (!ids.length || ids.some(id => !columnsById[id])) return;
    const rightColumnsNow = columnsById[rightId];
    const leftColumnsNow = columnsById[leftId];
    if (
      rightId &&
      rightId !== leftId &&
      leftColumnsNow?.length &&
      rightColumnsNow?.length &&
      sharedIdOptions(leftColumnsNow, rightColumnsNow).length
    ) {
      return;
    }
    const partner = joinPartnerId(leftId, ids, columnsById);
    if (partner && partner !== rightId) setRightId(partner);
  }, [rightChosen, leftId, rightId, fileIdKey, columnsById]);

  const pairKey = leftId && rightId && leftId !== rightId ? `${leftId}|${rightId}` : '';
  useEffect(() => {
    if (!pairKey || suggestionsByPair[pairKey]) return;
    let cancelled = false;
    void suggestJoinKeys(leftId, rightId, getStytchBearerForTensrApi())
      .then(result => {
        if (!cancelled)
          setSuggestionsByPair(current => ({ ...current, [pairKey]: result.pairs || [] }));
      })
      .catch(() => {
        if (!cancelled) setSuggestionsByPair(current => ({ ...current, [pairKey]: 'failed' }));
      });
    return () => {
      cancelled = true;
    };
  }, [pairKey, leftId, rightId, suggestionsByPair]);

  const suggestionState = pairKey ? suggestionsByPair[pairKey] : undefined;
  const suggestions = Array.isArray(suggestionState) ? suggestionState : null;
  const suggestionsPending = Boolean(pairKey) && !suggestionState;

  const leftColumns = columnsById[leftId];
  const rightColumns = columnsById[rightId];
  const columnsLoaded = Boolean(leftColumns && rightColumns);
  const keyOptions = useMemo(
    () => joinKeyOptions(leftColumns || [], rightColumns || [], suggestions || []),
    [leftColumns, rightColumns, suggestions]
  );
  const noSharedColumn = columnsLoaded && !keyOptions.length;
  const byHand = pairMode || noSharedColumn;
  const selectedKey =
    (byHand
      ? manualJoinKey(leftColumns || [], rightColumns || [], manualLeft, manualRight)
      : keyOptions.find(option => joinKeyValue(option) === keyName)) || null;

  useEffect(() => {
    setManualLeft('');
    setManualRight('');
    setPairMode(false);
  }, [leftId, rightId]);

  useEffect(() => {
    if (!keyOptions.length || suggestionsPending) {
      setKeyName('');
      return;
    }
    const fallback = defaultJoinKey(keyOptions, suggestions, leftColumns || []);
    setKeyName(current =>
      keyOptions.some(option => joinKeyValue(option) === current)
        ? current
        : fallback
          ? joinKeyValue(fallback)
          : ''
    );
  }, [keyOptions, suggestions, suggestionsPending]);

  useEffect(() => {
    setReport(null);
    setKeepRepeats(false);
  }, [leftId, rightId, how, keyName, manualLeft, manualRight, pairMode]);

  const startPairMode = () => {
    setPairMode(true);
    if (!manualLeft && !manualRight) {
      const best = (suggestions || [])[0];
      if (best) {
        setManualLeft(best.left);
        setManualRight(best.right);
      }
    }
  };

  const mergeBody = (allowMany = false) => {
    if (!selectedKey) return null;
    const keyMap =
      selectedKey.leftName === selectedKey.rightName
        ? undefined
        : { [selectedKey.leftName]: selectedKey.rightName };
    return {
      secondary_dataset_id: rightId,
      merge_type: how,
      keys: [selectedKey.leftName],
      ...(keyMap ? { key_map: keyMap } : {}),
      ...(allowMany ? { allow_many: true } : {}),
    };
  };

  const preview = () => {
    const body = mergeBody();
    if (!leftId || !rightId || !body || leftId === rightId) return;
    const token = getStytchBearerForTensrApi();
    setBusy(true);
    setError(null);
    setReport(null);
    void mergeDatasets(leftId, { ...body, preview: true }, token)
      .then(result => {
        if ((result as MergePreviewResult).preview) {
          setReport((result as MergePreviewResult).merge_report);
          return;
        }
        setReport((result as { merge_report?: MergeReport }).merge_report || null);
      })
      .catch(err => setError(err instanceof Error ? err.message : 'The preview did not run.'))
      .finally(() => setBusy(false));
  };

  const join = () => {
    const body = mergeBody(duplicateGate !== 'none');
    if (!leftId || !rightId || !body || leftId === rightId || !report || busy) return;
    if (duplicateGate === 'multiplies' && !keepRepeats) return;
    const token = getStytchBearerForTensrApi();
    const previous = activeDatasetId || leftId;
    setBusy(true);
    setError(null);
    void mergeDatasets(leftId, body, token)
      .then(result => {
        const nextId =
          ('dataset_id' in result && result.dataset_id) ||
          ('derived_dataset_id' in result && result.derived_dataset_id) ||
          '';
        if (!nextId) throw new Error('The join did not return a dataset.');
        return moveDatasetToProject(projectId, String(nextId)).then(() => String(nextId));
      })
      .then(nextId =>
        flowJson(`/api/projects/${projectId}`, {
          method: 'PATCH',
          body: JSON.stringify({ active_dataset_id: nextId }),
        }).then(() => nextId)
      )
      .then(nextId => {
        showDatasetVersionUndoToast({
          projectId,
          previousDatasetId: previous,
          currentDatasetId: nextId,
          title: 'Joined as a new file',
          onRestored: () => onChanged(),
        });
        onChanged();
        onDone();
      })
      .catch(err => setError(err instanceof Error ? err.message : 'The join did not save.'))
      .finally(() => setBusy(false));
  };

  const duplicateGate = joinDuplicateGate(report);
  const canPreview = Boolean(leftId && rightId && selectedKey && leftId !== rightId);
  const fileName = (id: string) => {
    const index = files.findIndex(file => datasetRowId(file) === id);
    return index >= 0 ? fileTitles[index] : 'The file';
  };
  const noSharedHint = noSharedColumnHint(
    fileName(leftId),
    fileName(rightId),
    leftColumns || [],
    rightColumns || []
  );

  return (
    <>
      <DialogHeader>
        <DialogTitle>Join files</DialogTitle>
        <DialogDescription>
          Pick two files and a matching ID column. Preview matched and unmatched counts, then save a
          new copy.
        </DialogDescription>
      </DialogHeader>
      <div className="flow-stack sources-join">
        <ChoiceSelect
          aria-label="First file"
          noun="file"
          value={leftId}
          onValueChange={value => {
            setLeftId(value);
            if (value === rightId) setRightId('');
          }}
          options={fileOptions}
        />
        <ChoiceSelect
          aria-label="Second file"
          noun="file"
          value={rightId}
          onValueChange={value => {
            setRightChosen(true);
            setRightId(value);
          }}
          options={fileOptions.filter(option => option.value !== leftId)}
        />
        <ChoiceSelect
          aria-label="Join type"
          value={how}
          onValueChange={value => setHow(value as JoinHow)}
          options={[
            { value: 'left', label: 'Left join — keep every row in the first file' },
            { value: 'inner', label: 'Inner join — only rows that match' },
          ]}
        />
        {byHand ? (
          <>
            <div className="sources-join-pair">
              <ChoiceSelect
                aria-label="Column in first file"
                value={manualLeft}
                onValueChange={setManualLeft}
                options={(leftColumns || []).map(column => ({
                  value: column.name,
                  label: columnDisplay(column),
                }))}
                placeholder="Column in first file"
              />
              <ChoiceSelect
                aria-label="Column in second file"
                value={manualRight}
                onValueChange={setManualRight}
                options={(rightColumns || []).map(column => ({
                  value: column.name,
                  label: columnDisplay(column),
                }))}
                placeholder="Column in second file"
              />
            </div>
            {noSharedColumn && leftId && rightId && leftId !== rightId ? (
              <div className="sources-join-hint" role="note">
                <strong>{noSharedHint.title}</strong>
                <p>{noSharedHint.detail}</p>
                <p className="flow-muted">{noSharedHint.action}</p>
              </div>
            ) : null}
            {!noSharedColumn ? (
              <Button className="flow-btn" type="button" onClick={() => setPairMode(false)}>
                Pick from the matching columns
              </Button>
            ) : null}
          </>
        ) : (
          <>
            <ChoiceSelect
              aria-label="ID column"
              value={keyName}
              onValueChange={setKeyName}
              options={keyOptions.map(option => ({
                value: joinKeyValue(option),
                label: option.label,
              }))}
              disabled={!keyOptions.length}
              placeholder="ID column"
            />
            {keyOptions.length && !suggestionsPending && !keyName ? (
              <div className="sources-join-hint" role="note">
                <strong>No column looks like an ID</strong>
                <p>
                  None of the columns the files share is different on every row. Joining on one that
                  repeats would multiply rows.
                </p>
                <p className="flow-muted">
                  Pick one anyway, or match columns with different names.
                </p>
              </div>
            ) : null}
            {columnsLoaded ? (
              <Button className="flow-btn" type="button" onClick={startPairMode}>
                Match columns with different names
              </Button>
            ) : null}
          </>
        )}
        {error ? <p className="flow-error">{error}</p> : null}
        {busy ? (
          <p className="flow-muted" role="status">
            Checking matched counts
          </p>
        ) : null}
        {report && !busy ? <JoinMatchPreview report={report} /> : null}
        {duplicateGate === 'multiplies' ? (
          <div className="sources-join-hint" role="note">
            <strong>Repeated IDs would multiply rows</strong>
            <p>
              Some IDs appear more than once in the second file, so a matching row in the first file
              would be repeated. Pick a column that is different on every row, or keep the repeats
              on purpose.
            </p>
            <label className="flow-row">
              <Checkbox
                checked={keepRepeats}
                onCheckedChange={checked => setKeepRepeats(checked === true)}
              />
              <span>Keep the repeats</span>
            </label>
          </div>
        ) : null}
        <div className="flow-row">
          <Button
            className="flow-btn"
            type="button"
            disabled={!canPreview || busy}
            onClick={preview}
          >
            {busy ? 'Checking…' : 'Show matched counts'}
          </Button>
          <Button
            className="flow-btn primary"
            type="button"
            disabled={!report || busy || (duplicateGate === 'multiplies' && !keepRepeats)}
            onClick={join}
          >
            {busy && report ? 'Joining…' : 'Join files'}
          </Button>
          <Button className="flow-btn" type="button" onClick={onDone}>
            Close
          </Button>
        </div>
      </div>
    </>
  );
}
