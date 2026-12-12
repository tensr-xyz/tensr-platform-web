'use client';
import { Loader } from '@/components/molecules/loading';

import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { flowJson } from '@/lib/flow-api';
import {
  SHARE_QUICK_PICKS,
  canSavePagePick,
  pagesSharedLabel,
  pickablePages,
  pickedIdsFromPages,
  pickerGroups,
  quickPickIds,
  sharePickerPages,
  sharedPageIdsWithDividers,
  type SharePickerPage,
  type SharePickerQuickPick,
} from '@/lib/report-page-sharing';

type SaveResult = { shared_count?: number; total_count?: number };

/** Pick which report pages the published link shows (Paper 6p, Displayr H098). */
export function SharePagesDialog({
  datasetId,
  onClose,
  onSaved,
}: {
  datasetId: string;
  onClose: () => void;
  onSaved: (counts: { shared: number; total: number }) => void;
}) {
  const [pages, setPages] = useState<SharePickerPage[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    void flowJson<{ document?: { pages?: unknown[] } | null }>(
      `/datasets/${datasetId}/report/document`
    )
      .then(body => {
        if (!live) return;
        const rows = sharePickerPages(body.document);
        setPages(rows);
        setPicked(pickedIdsFromPages(rows));
        setOpen(
          Object.fromEntries(pickerGroups(rows).map(group => [group.key, group.defaultExpanded]))
        );
      })
      .catch(err => {
        if (!live) return;
        setPages([]);
        setError(err instanceof Error ? err.message : 'Could not load report pages');
      });
    return () => {
      live = false;
    };
  }, [datasetId]);

  const groups = useMemo(() => pickerGroups(pages || []), [pages]);
  const total = pickablePages(pages || []).length;
  const activeQuick = useMemo<SharePickerQuickPick | null>(() => {
    if (!pages) return null;
    for (const pick of SHARE_QUICK_PICKS) {
      const ids = quickPickIds(pages, pick.key);
      if (ids.length === picked.size && ids.every(id => picked.has(id))) return pick.key;
    }
    return null;
  }, [pages, picked]);

  function setMany(ids: string[], on: boolean) {
    setPicked(current => {
      const next = new Set(current);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }

  async function save() {
    if (!pages || busy || !canSavePagePick(picked.size)) return;
    setBusy(true);
    setError('');
    try {
      const result = await flowJson<SaveResult>(`/datasets/${datasetId}/report/page-visibility`, {
        method: 'PATCH',
        body: JSON.stringify({ shared_page_ids: sharedPageIdsWithDividers(pages, picked) }),
      });
      onSaved({
        shared: result.shared_count ?? picked.size,
        total: result.total_count ?? pages.length,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save which pages are shared');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={next => !next && onClose()}>
      <DialogContent className="share-pages-dialog" aria-describedby="share-pages-note">
        <header className="share-pages-head">
          <DialogTitle>Choose pages to share</DialogTitle>
          <DialogDescription id="share-pages-note">
            People with the link see only the ticked pages. Unticked pages stay in your report.
          </DialogDescription>
        </header>

        <div className="share-pages-quick" role="group" aria-label="Quick picks">
          {SHARE_QUICK_PICKS.map(pick => (
            <Button
              key={pick.key}
              type="button"
              className="share-pages-chip"
              data-active={activeQuick === pick.key}
              aria-pressed={activeQuick === pick.key}
              disabled={!pages || busy}
              onClick={() => pages && setPicked(new Set(quickPickIds(pages, pick.key)))}
            >
              {pick.label}
            </Button>
          ))}
        </div>

        <div className="share-pages-groups" data-testid="share-page-groups" aria-busy={!pages}>
          {pages === null ? <Loader centered size="sm" message="Loading pages" /> : null}
          {pages && groups.length === 0 ? (
            <p className="share-pages-empty">
              This report has no pages yet. Add pages in Report, then choose which to share.
            </p>
          ) : null}
          {groups.map(group => {
            const ids = group.pages.map(page => page.id);
            const selected = ids.filter(id => picked.has(id)).length;
            const expanded = group.key in open ? open[group.key] === true : group.defaultExpanded;
            return (
              <div key={group.key}>
                <div className="share-pages-group-row">
                  <Checkbox
                    checked={selected === ids.length && ids.length > 0}
                    onCheckedChange={value => setMany(ids, value === true)}
                    aria-label={`Share ${group.label}`}
                  />
                  <Button
                    type="button"
                    className="share-pages-group-toggle"
                    aria-expanded={expanded}
                    onClick={() => setOpen(current => ({ ...current, [group.key]: !expanded }))}
                  >
                    <strong>{group.label}</strong>
                    <span>
                      {selected} of {ids.length}
                      {selected === 0 ? ' · hidden from the link' : ''}
                    </span>
                  </Button>
                </div>
                {expanded
                  ? group.pages.map((page, index) => (
                      <label key={page.id} className="share-pages-item">
                        <Checkbox
                          checked={picked.has(page.id)}
                          onCheckedChange={value => setMany([page.id], value === true)}
                          aria-label={`Share ${page.title}`}
                        />
                        <span>
                          {group.key === 'appendix'
                            ? `Q${index + 1} · ${page.title}`
                            : `${String(index + 1).padStart(2, '0')} · ${page.title}`}
                        </span>
                      </label>
                    ))
                  : null}
              </div>
            );
          })}
        </div>

        {error ? <p className="share-pages-error">{error}</p> : null}

        <footer className="share-pages-foot">
          <span>
            {picked.size === 0 && total > 0
              ? 'Pick at least one page to share'
              : pagesSharedLabel(picked.size, total)}
          </span>
          <span className="share-pages-actions">
            <Button type="button" className="version-history-ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="button"
              className="version-history-primary"
              disabled={busy || !pages || !canSavePagePick(picked.size)}
              onClick={() => void save()}
            >
              Save pages
            </Button>
          </span>
        </footer>
      </DialogContent>
    </Dialog>
  );
}
