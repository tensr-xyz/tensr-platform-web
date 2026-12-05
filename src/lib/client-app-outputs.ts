/** The saved-output list an app builder picks from: question labels, one entry per output (TEN-173). */
import { titledWithQuestions } from '@/lib/flow-report';

export type PickableRun = {
  id: string;
  title: string;
  op?: string;
  created_at?: string;
  datasetId?: string;
  base?: number | null;
  weighting?: string;
};

export type ColumnName = { name?: string; label?: string | null };

/** Method names a title can start with, as a person says them. */
const METHOD_NAMES: Record<string, string> = {
  kmeans: 'K-means clusters',
  'k-means': 'K-means clusters',
  hierarchical: 'Hierarchical clusters',
  kmedoids: 'K-medoids clusters',
  dbscan: 'DBSCAN clusters',
  pca: 'Principal components',
  efa: 'Factor analysis',
};

function sentence(text: string): string {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

/**
 * A title as a reader says it: variable names become question labels, a leading method code
 * becomes a name, `k=3` becomes "3 groups", and leftover snake_case reads as words.
 */
export function readableOutputTitle(title: string, columns: ColumnName[] = []): string {
  let text = titledWithQuestions(
    String(title || '').trim(),
    columns.map(column => ({ name: column.name || '', label: column.label || '' }))
  );
  text = text.replace(/^([A-Za-z][A-Za-z-]*)(?=\s*(?:[-–—·:]|$))/, (word: string) => {
    return METHOD_NAMES[word.toLowerCase()] || word;
  });
  text = text.replace(/\bk\s*=\s*(\d+)\b/gi, (_whole, count: string) =>
    count === '1' ? '1 group' : `${count} groups`
  );
  text = text.replace(/\b([A-Za-z0-9]+(?:_[A-Za-z0-9]+)+)\b/g, word => word.replace(/_/g, ' '));
  text = text
    .replace(/\s+[-–—]\s+/g, ' · ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return sentence(text);
}

function dayText(iso: string | undefined): string {
  const date = new Date(iso || '');
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** What makes two saved outputs the same output: the same figures asked of the same data. */
function sameOutputKey(run: PickableRun, label: string): string {
  return JSON.stringify([
    label.toLowerCase(),
    run.op || '',
    run.datasetId || '',
    run.base ?? null,
    (run.weighting || '').toLowerCase(),
  ]);
}

/**
 * Options for the Output picker. Titles use question labels. Runs that repeat the same output
 * (same title, analysis, data, base and weighting) collapse into the newest. Different outputs
 * that read the same still get told apart by base, then by when they were saved. An output an
 * app already uses is never dropped, so its widget keeps showing its name.
 */
export function outputPickerOptions(
  runs: PickableRun[],
  columnsByDataset: Record<string, ColumnName[]>,
  keepIds: string[] = []
): { value: string; label: string }[] {
  const keep = new Set(keepIds);
  const named = runs.map(run => ({
    run,
    label: readableOutputTitle(run.title, columnsByDataset[run.datasetId || ''] || []) || 'Output',
  }));
  // Newest first, so the survivor of a repeat is the latest save.
  const ordered = [...named].sort((a, b) =>
    String(b.run.created_at || '').localeCompare(String(a.run.created_at || ''))
  );
  const seen = new Set<string>();
  const kept: typeof named = [];
  for (const item of ordered) {
    const key = sameOutputKey(item.run, item.label);
    if (seen.has(key) && !keep.has(item.run.id)) continue;
    seen.add(key);
    kept.push(item);
  }
  const inOriginalOrder = named.filter(item => kept.includes(item));
  const byLabel = new Map<string, typeof named>();
  for (const item of inOriginalOrder) {
    const list = byLabel.get(item.label.toLowerCase()) || [];
    list.push(item);
    byLabel.set(item.label.toLowerCase(), list);
  }
  const options = inOriginalOrder.map(item => {
    const same = byLabel.get(item.label.toLowerCase()) || [];
    if (same.length < 2) return { value: item.run.id, label: item.label, run: item.run };
    const bases = new Set(same.map(other => other.run.base ?? null));
    const parts: string[] = [];
    if (bases.size > 1 && item.run.base != null) {
      parts.push(`base ${Math.round(item.run.base).toLocaleString('en-GB')}`);
    }
    const weightings = new Set(same.map(other => (other.run.weighting || '').toLowerCase()));
    if (weightings.size > 1 && item.run.weighting) parts.push(item.run.weighting.toLowerCase());
    return {
      value: item.run.id,
      label: parts.length ? `${item.label} (${parts.join(', ')})` : item.label,
      run: item.run,
    };
  });
  // Still the same words (different analysis, same base): tell them apart by when they were saved.
  const counts = new Map<string, number>();
  for (const option of options) {
    counts.set(option.label.toLowerCase(), (counts.get(option.label.toLowerCase()) || 0) + 1);
  }
  const taken = new Map<string, number>();
  return options.map(option => {
    if ((counts.get(option.label.toLowerCase()) || 0) < 2) {
      return { value: option.value, label: option.label };
    }
    const when = dayText(option.run.created_at);
    let label = when ? `${option.label} (saved ${when})` : option.label;
    const n = (taken.get(label.toLowerCase()) || 0) + 1;
    taken.set(label.toLowerCase(), n);
    if (n > 1) label = `${label} ${n}`;
    return { value: option.value, label };
  });
}
