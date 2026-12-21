/** Yjs text updates for Report / Slides co-editing over the JSON hub. */

import * as Y from 'yjs';

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  bytes.forEach(byte => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary);
}

export function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

export type TextShare = { doc: Y.Doc; text: Y.Text };

export function openTextShare(storedBase64: string, seed: string): TextShare {
  const doc = new Y.Doc();
  const text = doc.getText('t');
  if (storedBase64) {
    Y.applyUpdate(doc, base64ToBytes(storedBase64));
  } else if (seed) {
    text.insert(0, seed);
  }
  return { doc, text };
}

/** Apply a local string change as a Yjs edit so a concurrent edit is kept. */
export function applyLocalText(share: TextShare, next: string): string {
  const prev = share.text.toString();
  if (prev === next) return '';
  let start = 0;
  while (start < prev.length && start < next.length && prev[start] === next[start]) start += 1;
  let prevEnd = prev.length;
  let nextEnd = next.length;
  while (prevEnd > start && nextEnd > start && prev[prevEnd - 1] === next[nextEnd - 1]) {
    prevEnd -= 1;
    nextEnd -= 1;
  }
  const before = Y.encodeStateVector(share.doc);
  share.doc.transact(() => {
    if (prevEnd > start) share.text.delete(start, prevEnd - start);
    if (nextEnd > start) share.text.insert(start, next.slice(start, nextEnd));
  });
  return bytesToBase64(Y.encodeStateAsUpdate(share.doc, before));
}

export function applyRemoteText(share: TextShare, updateBase64: string): string {
  if (updateBase64) Y.applyUpdate(share.doc, base64ToBytes(updateBase64));
  return share.text.toString();
}

type ReportObjectLike = {
  id?: string;
  frame?: { x: number; y: number; w: number; h: number };
  text?: string;
  [key: string]: unknown;
};

type DocLike = {
  pages?: {
    id?: string;
    objects?: ReportObjectLike[];
    [key: string]: unknown;
  }[];
};

function objectRest(object: ReportObjectLike): string {
  const { frame: _frame, ...rest } = object;
  return JSON.stringify(rest);
}

function pageRest(page: NonNullable<DocLike['pages']>[number]): string {
  const { objects: _objects, ...rest } = page;
  return JSON.stringify(rest);
}

/** Object edits to send on the hub. Text itself travels as a Yjs update. */
export function reportOpsBetween(prev: DocLike, next: DocLike): Record<string, unknown>[] {
  const ops: Record<string, unknown>[] = [];
  const prevPages = new Map((prev.pages || []).map(page => [String(page.id || ''), page]));
  const nextPages = new Map((next.pages || []).map(page => [String(page.id || ''), page]));
  for (const page of next.pages || []) {
    const pageId = String(page.id || '');
    if (!pageId) continue;
    const prior = prevPages.get(pageId);
    if (!prior) {
      ops.push({ kind: 'upsert_page', pageId, page });
      continue;
    }
    if (pageRest(prior) !== pageRest(page)) {
      ops.push({ kind: 'upsert_page', pageId, page });
    }
  }
  for (const pageId of prevPages.keys()) {
    if (pageId && !nextPages.has(pageId)) ops.push({ kind: 'delete_page', pageId });
  }
  const before = new Map<string, { pageId: string; object: ReportObjectLike }>();
  for (const page of prev.pages || []) {
    for (const object of page.objects || []) {
      if (object?.id) before.set(object.id, { pageId: String(page.id || ''), object });
    }
  }
  const seen = new Set<string>();
  for (const page of next.pages || []) {
    const pageId = String(page.id || '');
    const pageIsNew = Boolean(pageId) && !prevPages.has(pageId);
    for (const object of page.objects || []) {
      if (!object?.id) continue;
      seen.add(object.id);
      if (pageIsNew) continue;
      const prior = before.get(object.id);
      if (!prior) {
        ops.push({ kind: 'upsert_object', pageId: page.id, object });
        continue;
      }
      if (objectRest(prior.object) !== objectRest(object)) {
        ops.push({ kind: 'upsert_object', pageId: page.id, object });
      }
      const frame = object.frame;
      const old = prior.object.frame;
      if (
        frame &&
        (!old || frame.x !== old.x || frame.y !== old.y || frame.w !== old.w || frame.h !== old.h)
      ) {
        ops.push({ kind: 'set_frame', objectId: object.id, frame });
      }
    }
  }
  for (const id of before.keys()) {
    if (!seen.has(id)) ops.push({ kind: 'delete_object', objectId: id });
  }
  return ops;
}
