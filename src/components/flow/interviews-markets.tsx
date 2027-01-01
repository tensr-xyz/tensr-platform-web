'use client';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';

import { useEffect, useMemo, useState } from 'react';
import { flowJson } from '@/lib/flow-api';
import './interviews-markets.css';
import { BULK_TRANSCRIBE_LABEL, BULK_TRANSLATE_LABEL } from './interviews-markets-labels';

export { BULK_TRANSCRIBE_LABEL, BULK_TRANSLATE_LABEL };

export type MarketRow = {
  id: string;
  label: string;
  code?: string;
  segment?: string;
  interview_count?: number;
  interview_ids?: string[];
  guide_filename?: string;
  transcribed?: string;
  english_alongside?: string;
};

export type MarketGridCell = { hit?: number; base?: number; label?: string };
export type MarketGridRow = {
  kind?: string;
  id?: string;
  label?: string;
  segment?: string;
  cells?: Record<string, MarketGridCell>;
};

type Overview = {
  markets?: MarketRow[];
  market_count?: number;
  interview_count?: number;
  summary?: string;
};

type GridPayload = {
  themes?: string[];
  rows?: MarketGridRow[];
  footnote?: string;
};

export function marketPaletteActions(selectedCount: number): Array<{
  name: string;
  hint: string;
}> {
  const n = Math.max(0, selectedCount);
  return [
    {
      name: BULK_TRANSLATE_LABEL,
      hint: n ? `${n} files` : 'Selected interviews',
    },
    {
      name: BULK_TRANSCRIBE_LABEL,
      hint: n ? `${n} media files` : 'Selected media',
    },
  ];
}

export function InterviewsMarketsPanel({
  projectId,
  onBulkTranslate,
  onBulkTranscribe,
}: {
  projectId: string;
  onBulkTranslate?: (sourceIds: string[]) => void | Promise<void>;
  onBulkTranscribe?: (sourceIds: string[]) => void | Promise<void>;
}) {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [grid, setGrid] = useState<GridPayload | null>(null);
  const [selectedId, setSelectedId] = useState('');
  const [compareFilter, setCompareFilter] = useState('all');
  const [compareAnswer, setCompareAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draftLabel, setDraftLabel] = useState('');
  const [interviews, setInterviews] = useState<
    Array<{ id: string; display_label?: string; filename?: string }>
  >([]);
  const [assignIds, setAssignIds] = useState<string[]>([]);

  const load = () => {
    void flowJson<Overview>(`/api/projects/${projectId}/markets`)
      .then(page => {
        setOverview(page);
        const first = page.markets?.[0]?.id || '';
        setSelectedId(current => (page.markets?.some(row => row.id === current) ? current : first));
      })
      .catch(err => setError(err instanceof Error ? err.message : 'Could not load markets'));
    void flowJson<GridPayload>(`/api/projects/${projectId}/markets/grid`)
      .then(setGrid)
      .catch(() => setGrid({ rows: [], themes: [] }));
    void flowJson<{
      interviews?: Array<{ id: string; display_label?: string; filename?: string }>;
    }>(`/api/projects/${projectId}/interviews`)
      .then(page => setInterviews(page.interviews || []))
      .catch(() => setInterviews([]));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  const selected = (overview?.markets || []).find(row => row.id === selectedId);
  const selectedIds = selected?.interview_ids || [];
  const palette = marketPaletteActions(selectedIds.length);

  useEffect(() => {
    setAssignIds(selected?.interview_ids || []);
  }, [selected?.id, selected?.interview_ids]);

  useEffect(() => {
    if (!selected) {
      setCompareAnswer('');
      return;
    }
    const theme = (grid?.themes || [])[0] || '';
    void flowJson<{ answer?: string }>(`/api/projects/${projectId}/markets/compare`, {
      method: 'POST',
      body: JSON.stringify({
        theme,
        message: theme ? `Where do markets differ on ${theme}?` : 'Compare markets with counts',
      }),
    })
      .then(page => setCompareAnswer(page.answer || ''))
      .catch(() => setCompareAnswer(''));
  }, [projectId, selected?.id, grid?.themes?.[0]]);

  const addMarket = async () => {
    const label = draftLabel.trim();
    if (!label) {
      setError('Name the market first.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const markets = [
        ...(overview?.markets || []).map(row => ({
          id: row.id,
          label: row.label,
          code: row.code,
          guide_filename: row.guide_filename,
        })),
        { label },
      ];
      await flowJson(`/api/projects/${projectId}/markets`, {
        method: 'POST',
        body: JSON.stringify({ markets }),
      });
      setDraftLabel('');
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add the market.');
    } finally {
      setBusy(false);
    }
  };

  const saveAssign = async () => {
    if (!selected) return;
    setBusy(true);
    setError(null);
    try {
      await flowJson(`/api/projects/${projectId}/markets/${selected.id}/interviews`, {
        method: 'POST',
        body: JSON.stringify({ source_ids: assignIds }),
      });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not assign interviews.');
    } finally {
      setBusy(false);
    }
  };

  const runAction = async (name: string) => {
    if (!selectedIds.length) {
      setError('Select a market with interviews first.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (name === BULK_TRANSLATE_LABEL) {
        if (onBulkTranslate) await onBulkTranslate(selectedIds);
        else {
          await flowJson(`/api/projects/${projectId}/markets/bulk-translate`, {
            method: 'POST',
            body: JSON.stringify({ source_ids: selectedIds }),
          });
        }
      } else if (name === BULK_TRANSCRIBE_LABEL) {
        if (onBulkTranscribe) await onBulkTranscribe(selectedIds);
        else {
          await flowJson(`/api/projects/${projectId}/markets/bulk-transcribe`, {
            method: 'POST',
            body: JSON.stringify({ source_ids: selectedIds }),
          });
        }
      }
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  };

  const themes = grid?.themes || [];
  const filteredAnswer = useMemo(() => {
    if (!compareAnswer || compareFilter === 'all') return compareAnswer;
    const market = (overview?.markets || []).find(
      row => row.code === compareFilter || row.label === compareFilter
    );
    if (!market) return compareAnswer;
    return compareAnswer
      .split('\n')
      .filter(
        line =>
          line.includes(market.label) ||
          line.startsWith('Where') ||
          line.includes('highest') ||
          line.includes('lowest')
      )
      .join('\n');
  }, [compareAnswer, compareFilter, overview?.markets]);

  return (
    <div className="im-markets-shell" data-testid="interviews-markets">
      <div className="im-markets">
        <header className="im-markets-head">
          <h1 className="im-markets-title">Markets</h1>
          <p className="im-markets-sub">
            {overview?.summary ||
              `${overview?.market_count || 0} markets · ${overview?.interview_count || 0} interviews`}
            {(overview?.market_count || 0) > 0 ? ' · each analysed in its own language.' : ''}
          </p>
          <form
            className="im-markets-add"
            onSubmit={event => {
              event.preventDefault();
              void addMarket();
            }}
          >
            <Input
              value={draftLabel}
              onChange={event => setDraftLabel(event.target.value)}
              aria-label="New market name"
              placeholder="Market name"
            />
            <Button type="submit" disabled={busy}>
              Add market
            </Button>
          </form>
        </header>

        <div className="im-markets-table" role="table" aria-label="Markets">
          <div className="im-markets-cols" role="row">
            <span className="im-col-market">Market</span>
            <span className="im-col-count">Interviews</span>
            <span className="im-col-guide">Discussion guide</span>
            <span className="im-col-tx">Transcribed</span>
            <span className="im-col-en">English alongside</span>
            <span className="im-col-seg">Segment</span>
          </div>
          {(overview?.markets || []).map(row => {
            const en = row.english_alongside || '';
            const warn = en.includes('running');
            const ok = !warn && /^\d+ of \d+$/.test(en.trim());
            return (
              <Button
                key={row.id}
                type="button"
                className="im-markets-row"
                role="row"
                data-active={row.id === selectedId}
                onClick={() => setSelectedId(row.id)}
              >
                <span className="im-col-market">{row.label}</span>
                <span className="im-col-count">{row.interview_count ?? 0}</span>
                <span className="im-col-guide">{row.guide_filename || '—'}</span>
                <span className="im-col-tx">{row.transcribed || '—'}</span>
                <span className="im-col-en" data-warn={warn} data-ok={ok}>
                  {en || '—'}
                </span>
                <span className="im-col-seg">{row.segment || `Market = ${row.code || ''}`}</span>
              </Button>
            );
          })}
          {!overview?.markets?.length ? (
            <p className="im-markets-sub" style={{ padding: '12px 14px' }}>
              Add markets so one project can hold every market. Guides can be shared or per market.
            </p>
          ) : null}
        </div>

        {selected ? (
          <div className="im-markets-assign" data-testid="market-assign">
            <strong>Assign interviews to {selected.label}</strong>
            {interviews.map(row => {
              const checked = assignIds.includes(row.id);
              return (
                <label key={row.id}>
                  <Checkbox
                    checked={checked}
                    onCheckedChange={() =>
                      setAssignIds(current =>
                        checked ? current.filter(id => id !== row.id) : [...current, row.id]
                      )
                    }
                  />
                  {row.display_label || row.filename || row.id}
                </label>
              );
            })}
            <Button type="button" disabled={busy} onClick={() => void saveAssign()}>
              Save assignment
            </Button>
          </div>
        ) : null}

        {selected ? (
          <div className="im-cmdk" role="listbox" aria-label="Market actions">
            <div className="im-cmdk-head">
              ⌘K · {selectedIds.length} {selected.label} files selected · type an action
            </div>
            {palette.map((item, index) => (
              <Button
                key={item.name}
                type="button"
                className="im-cmdk-item"
                role="option"
                data-active={index === 0}
                disabled={busy}
                onClick={() => void runAction(item.name)}
              >
                <span>{item.name}</span>
                <span>{item.hint}</span>
              </Button>
            ))}
            <Button type="button" className="im-cmdk-item" disabled>
              <span>Set segment Market</span>
              <span>{selected.code || '—'}</span>
            </Button>
          </div>
        ) : null}

        <div className="im-markets-grid" aria-label="Grid one row per market">
          <div className="im-grid-head">
            <strong>Grid · one row per market</strong>
            <span>
              {grid?.footnote || 'x of y = interviews coded with that theme · not sig-tested'}
            </span>
          </div>
          <div className="im-markets-cols">
            <span className="im-grid-label">Row</span>
            {themes.map(theme => (
              <span key={theme} className="im-grid-cell">
                {theme}
              </span>
            ))}
          </div>
          {(grid?.rows || []).map(row => (
            <div
              key={`${row.kind}-${row.id || row.label}`}
              className="im-grid-row"
              data-kind={row.kind || 'market'}
            >
              <span className="im-grid-label">{row.label}</span>
              {themes.map(theme => (
                <span key={theme} className="im-grid-cell">
                  {row.cells?.[theme]?.label || '—'}
                </span>
              ))}
            </div>
          ))}
        </div>
        {error ? <p className="im-compare-note">{error}</p> : null}
      </div>

      <aside className="im-compare" aria-label="Compare markets">
        <h2>Compare markets</h2>
        <div className="im-compare-filters">
          <Button
            type="button"
            data-active={compareFilter === 'all'}
            onClick={() => setCompareFilter('all')}
          >
            All
          </Button>
          {(overview?.markets || []).map(row => (
            <Button
              key={row.id}
              type="button"
              data-active={compareFilter === (row.code || row.label)}
              onClick={() => setCompareFilter(row.code || row.label)}
            >
              {row.code || row.label}
            </Button>
          ))}
        </div>
        <p className="im-compare-answer">{filteredAnswer || 'Ask chat how markets compare.'}</p>
        <p className="im-compare-note">
          Quotes stay in the spoken language. Market is a segment — one grid row per market.
        </p>
      </aside>
    </div>
  );
}
