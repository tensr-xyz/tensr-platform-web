/** Filter and label helpers for Report · History (Paper TEN-100). */

export type HistoryRunRow = {
  id: string;
  title: string;
  op: string;
  created_at: string;
  status?: string;
  who?: string;
  source?: string;
};

export type HistoryFilters = {
  query: string;
  who: string;
  type: string;
  status: string;
};

export function historyTypeLabel(op: string): string {
  const key = String(op || '')
    .trim()
    .toLowerCase();
  if (!key) return '—';
  if (key === 'banner_table' || key === 'crosstab') return 'Crosstab';
  if (key === 'anova_oneway' || key === 'anova') return 'ANOVA';
  if (key.includes('driver')) return 'Drivers';
  if (key.includes('ttest') || key === 'independent_ttest') return 't-test';
  if (key.includes('regression')) return 'Regression';
  return key.replace(/_/g, ' ');
}

export function historyStatusLabel(status?: string): {
  label: string;
  tone: 'ok' | 'warn' | 'fail' | 'plain';
} {
  const raw = String(status || '')
    .trim()
    .toLowerCase();
  if (!raw || raw === 'complete' || raw === 'ok' || raw === 'verified') {
    return { label: 'Checked in R', tone: 'ok' };
  }
  if (raw === 'outdated' || raw.includes('wave')) {
    return { label: 'Outdated · new wave', tone: 'warn' };
  }
  if (raw === 'failed' || raw === 'error') {
    return { label: 'Failed', tone: 'fail' };
  }
  if (raw === 'pending' || raw === 'running') {
    return { label: 'Running', tone: 'plain' };
  }
  return { label: String(status), tone: 'plain' };
}

export function formatHistoryWhen(iso: string, now = new Date()): string {
  try {
    const date = new Date(iso);
    if (!Number.isFinite(date.getTime())) return iso;
    const sameDay =
      date.getFullYear() === now.getFullYear() &&
      date.getMonth() === now.getMonth() &&
      date.getDate() === now.getDate();
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    const wasYesterday =
      date.getFullYear() === yesterday.getFullYear() &&
      date.getMonth() === yesterday.getMonth() &&
      date.getDate() === yesterday.getDate();
    const time = date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
    if (sameDay) return `Today ${time}`;
    if (wasYesterday) return `Yesterday ${time}`;
    return date.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export type HistoryTableName = {
  table_number?: number | null;
  label?: string | null;
  definition?: {
    stub_key?: string | null;
    banners?: string[] | null;
  } | null;
};

function bodyColumns(value: unknown): string[] {
  const names: string[] = [];
  const walk = (node: unknown) => {
    if (typeof node === 'string' && node.trim()) {
      names.push(node.trim());
      return;
    }
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    const row = node as { column?: unknown; name?: unknown; columns?: unknown };
    const named = String(row.column || row.name || '').trim();
    if (named) names.push(named);
    if (Array.isArray(row.columns)) row.columns.forEach(walk);
  };
  walk(value);
  return Array.from(new Set(names));
}

function runTableColumns(body: Record<string, unknown> | null | undefined): {
  stubs: string[];
  banners: string[];
} {
  if (!body) return { stubs: [], banners: [] };
  const stubs =
    bodyColumns(body.stubs).length > 0
      ? bodyColumns(body.stubs)
      : bodyColumns(body.stub_columns).length > 0
        ? bodyColumns(body.stub_columns)
        : bodyColumns(body.stub_column || body.stub || body.column_a);
  const banners =
    bodyColumns(body.banner).length > 0
      ? bodyColumns(body.banner)
      : bodyColumns(body.banners).length > 0
        ? bodyColumns(body.banners)
        : bodyColumns(body.banner_column || body.column_b);
  return { stubs, banners };
}

function tableMatchesBody(
  table: HistoryTableName,
  body: Record<string, unknown> | null | undefined
) {
  const { stubs, banners } = runTableColumns(body);
  if (!stubs.length) return false;
  const stubKey = String(table.definition?.stub_key || '').trim();
  if (stubKey) {
    try {
      const wanted = JSON.parse(stubKey) as unknown;
      if (JSON.stringify(wanted) !== JSON.stringify(stubs)) return false;
    } catch {
      return false;
    }
  } else {
    return false;
  }
  const atoms = Array.isArray(table.definition?.banners) ? table.definition?.banners || [] : [];
  if (banners.length && atoms.length) {
    return banners.every(column => atoms.some(atom => String(atom).includes(column)));
  }
  return true;
}

function genericHistoryTitle(title: string, op: string): boolean {
  const folded = title.trim().toLowerCase();
  if (!folded) return true;
  if (folded === 'custom tables' || folded === 'banner table' || folded === 'banner_table')
    return true;
  const raw = op.replace(/_/g, ' ').toLowerCase();
  return folded === raw || folded === op.toLowerCase();
}

/** History What: the saved table's T number and question, never only Custom Tables. */
export function historyRunTitle(
  run: { op: string; title?: string; body?: Record<string, unknown> | null },
  tables: HistoryTableName[] = []
): string {
  const title = String(run.title || '').trim();
  if (/^T\d+\s·\s/.test(title)) return title;
  const named = tables
    .map(table => ({
      ...table,
      number: Number(table.table_number) || 0,
      label: String(table.label || '').trim(),
    }))
    .filter(table => table.number > 0 && table.label);
  const matched = run.body ? named.find(table => tableMatchesBody(table, run.body)) : undefined;
  const exact = named.find(
    table => table.label === title || title.includes(table.label) || table.label.includes(title)
  );
  const banner =
    run.op === 'banner_table' || run.op === 'batch_banner_tables' || run.op === 'crosstab';
  const chosen =
    matched ||
    exact ||
    (banner && genericHistoryTitle(title, run.op) && named.length === 1 ? named[0] : undefined);
  if (chosen) return `T${chosen.number} · ${chosen.label}`;
  if (title && !genericHistoryTitle(title, run.op)) return title;
  return title || run.op;
}

export function filterHistoryRuns(runs: HistoryRunRow[], filters: HistoryFilters): HistoryRunRow[] {
  const query = filters.query.trim().toLowerCase();
  const who = filters.who.trim().toLowerCase();
  const type = filters.type.trim().toLowerCase();
  const status = filters.status.trim().toLowerCase();
  return runs.filter(run => {
    if (query) {
      const hay = `${run.title} ${run.op} ${run.who || ''} ${run.source || ''}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    if (who && who !== 'anyone') {
      const label = `${run.who || ''} ${run.source || ''}`.toLowerCase();
      if (!label.includes(who)) return false;
    }
    if (type && type !== 'any') {
      if (historyTypeLabel(run.op).toLowerCase() !== type && run.op.toLowerCase() !== type) {
        return false;
      }
    }
    if (status && status !== 'any') {
      const shown = historyStatusLabel(run.status).label.toLowerCase();
      if (!shown.includes(status) && String(run.status || '').toLowerCase() !== status) {
        return false;
      }
    }
    return true;
  });
}
