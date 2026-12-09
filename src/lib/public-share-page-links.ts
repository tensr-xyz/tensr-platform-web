import { resolveTextHref, type PageNavKind } from '@/lib/report-document';
import type { PublicSharePageObject, PublicShareReportPage } from '@/lib/public-share';

export type PublicPageLinkTarget =
  | { kind: 'page'; pageId: string }
  | { kind: 'url'; url: string }
  | { kind: 'nav'; nav: PageNavKind };

/** Resolve a stored href to an in-report page (when shared), relative nav, or an external URL. */
export function resolvePublicPageHref(
  href: unknown,
  sharedPageIds: ReadonlySet<string>
): PublicPageLinkTarget | null {
  const resolved = resolveTextHref(href);
  if (!resolved) return null;
  if (resolved.kind === 'url') return { kind: 'url', url: resolved.url };
  if (resolved.kind === 'nav') return { kind: 'nav', nav: resolved.nav };
  if (!sharedPageIds.has(resolved.pageId)) return null;
  return { kind: 'page', pageId: resolved.pageId };
}

/**
 * Turn a relative page: link into a concrete shared page id.
 * `back` uses the viewer's page history (most recent prior id that is still shared).
 */
export function resolvePublicNavTarget(
  nav: PageNavKind,
  args: {
    pageIds: readonly string[];
    currentPageId: string;
    history: readonly string[];
  }
): string | null {
  const { pageIds, currentPageId, history } = args;
  const ids = pageIds.filter(Boolean);
  if (!ids.length) return null;
  if (nav === 'back') {
    for (let i = history.length - 1; i >= 0; i -= 1) {
      const prior = history[i];
      if (prior && prior !== currentPageId && ids.includes(prior)) return prior;
    }
    return null;
  }
  const at = ids.indexOf(currentPageId);
  const index = at < 0 ? 0 : at;
  if (nav === 'next') return ids[index + 1] || null;
  if (nav === 'previous') return index > 0 ? ids[index - 1] : null;
  return null;
}

export type PublicTextSegment = {
  text: string;
  target: PublicPageLinkTarget | null;
};

/** Split a text object into plain and linked segments for the public viewer. */
export function publicTextSegments(
  object: PublicSharePageObject | undefined,
  sharedPageIds: ReadonlySet<string>
): PublicTextSegment[] {
  if (!object) return [];
  const runs = Array.isArray(object.runs) ? object.runs : [];
  if (runs.length) {
    const segments: PublicTextSegment[] = [];
    for (const run of runs) {
      const text = String(run?.text || '');
      if (!text) continue;
      segments.push({
        text,
        target: resolvePublicPageHref(run?.href, sharedPageIds),
      });
    }
    if (segments.length) return segments;
  }
  const text = String(object.text || '').trim();
  if (!text) return [];
  return [{ text, target: resolvePublicPageHref(object.href, sharedPageIds) }];
}

/** Evidence page ids linked from text objects on this page. */
export function evidencePageIdsFromPage(
  page: PublicShareReportPage | undefined,
  sharedPageIds: ReadonlySet<string>
): string[] {
  if (!page?.objects?.length) return [];
  const ids: string[] = [];
  const seen = new Set<string>();
  for (const obj of page.objects) {
    if (obj.kind !== 'text') continue;
    for (const segment of publicTextSegments(obj, sharedPageIds)) {
      if (segment.target?.kind !== 'page') continue;
      const pageId = segment.target.pageId;
      if (seen.has(pageId)) continue;
      seen.add(pageId);
      ids.push(pageId);
    }
  }
  return ids;
}
