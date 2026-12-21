'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { wsService } from '@/hooks/ui/use-session';
import {
  applyLocalText,
  applyRemoteText,
  openTextShare,
  type TextShare,
} from '@/lib/report-collab';
import type { ReportDocument } from '@/lib/report-document';

export type ReportCursor = {
  userId: string;
  userName: string;
  pageId?: string;
  objectId?: string;
  x?: number;
  y?: number;
};

export function useReportCollab({
  datasetId,
  projectId,
  enabled,
  onDocument,
  onRemoteText,
}: {
  datasetId: string | null;
  projectId: string | null;
  enabled: boolean;
  onDocument: (document: ReportDocument) => void;
  onRemoteText?: (objectId: string, text: string) => void;
}) {
  const [connected, setConnected] = useState(false);
  const [cursors, setCursors] = useState<ReportCursor[]>([]);
  const shares = useRef(new Map<string, TextShare>());
  const texts = useRef<Record<string, string>>({});
  const onDocumentRef = useRef(onDocument);
  onDocumentRef.current = onDocument;
  const onRemoteTextRef = useRef(onRemoteText);
  onRemoteTextRef.current = onRemoteText;

  useEffect(() => {
    if (!enabled || !datasetId || !projectId) {
      setConnected(false);
      return;
    }
    const subscribe = () => {
      wsService.joinProject(projectId, 'Report');
      wsService.sendReportMessage({
        type: 'subscribe_report',
        datasetId,
        projectId,
      });
    };
    const stop = wsService.onReportMessage(message => {
      if (message.datasetId && message.datasetId !== datasetId) return;
      if (message.type === 'report_state') {
        texts.current = (message.texts || {}) as Record<string, string>;
        shares.current.forEach(share => share.doc.destroy());
        shares.current.clear();
        if (message.document) onDocumentRef.current(message.document as ReportDocument);
        setConnected(true);
        return;
      }
      if (message.type === 'report_text_applied') {
        const objectId = String(message.objectId || '');
        const update = String(message.update || '');
        if (objectId && update) texts.current[objectId] = update;
        const share = shares.current.get(objectId);
        if (share && update) applyRemoteText(share, update);
        const shown =
          typeof message.text === 'string' && message.text
            ? message.text
            : share
              ? share.text.toString()
              : '';
        if (objectId && shown) onRemoteTextRef.current?.(objectId, shown);
        if (message.document) onDocumentRef.current(message.document as ReportDocument);
        return;
      }
      if (message.type === 'report_op_applied' && message.document) {
        onDocumentRef.current(message.document as ReportDocument);
        return;
      }
      if (message.type === 'report_cursor' && message.userId) {
        setCursors(current => {
          const next = current.filter(cursor => cursor.userId !== message.userId);
          next.push({
            userId: String(message.userId),
            userName: String(message.userName || 'Someone'),
            pageId: message.pageId ? String(message.pageId) : undefined,
            objectId: message.objectId ? String(message.objectId) : undefined,
            x: typeof message.x === 'number' ? message.x : undefined,
            y: typeof message.y === 'number' ? message.y : undefined,
          });
          return next;
        });
      }
    });
    subscribe();
    const stopReady = wsService.onWsReady(ready => {
      if (ready) subscribe();
    });
    const retry = window.setTimeout(() => {
      if (!wsService.isSocketOpen) return;
      subscribe();
    }, 800);
    const retryAgain = window.setTimeout(() => {
      if (!wsService.isSocketOpen) return;
      subscribe();
    }, 1800);
    return () => {
      stop();
      stopReady();
      window.clearTimeout(retry);
      window.clearTimeout(retryAgain);
      wsService.unsubscribeFromReport(datasetId);
      setConnected(false);
    };
  }, [datasetId, projectId, enabled]);

  const shareFor = useCallback((objectId: string, seed: string) => {
    const existing = shares.current.get(objectId);
    if (existing) return existing;
    const share = openTextShare(texts.current[objectId] || '', seed);
    shares.current.set(objectId, share);
    return share;
  }, []);

  const sendText = useCallback(
    (objectId: string, seed: string, next: string) => {
      if (!connected || !datasetId || !projectId) return;
      const share = shareFor(objectId, seed);
      const update = applyLocalText(share, next);
      if (!update) return;
      wsService.sendReportMessage({
        type: 'report_text',
        datasetId,
        projectId,
        objectId,
        update,
      });
    },
    [connected, datasetId, projectId, shareFor]
  );

  const sendOp = useCallback(
    (op: Record<string, unknown>) => {
      if (!connected || !datasetId || !projectId) return;
      wsService.sendReportMessage({ type: 'report_op', datasetId, projectId, op });
    },
    [connected, datasetId, projectId]
  );

  const sendCursor = useCallback(
    (cursor: { pageId: string; objectId?: string; x: number; y: number }) => {
      if (!connected || !datasetId || !projectId) return;
      wsService.sendReportMessage({
        type: 'report_cursor',
        datasetId,
        projectId,
        ...cursor,
      });
    },
    [connected, datasetId, projectId]
  );

  return { connected, cursors, sendText, sendOp, sendCursor };
}
