'use client';

/**
 * ⌘K launchers for TEN-302 C62 bulk translate / bulk transcribe.
 * Opens Interviews → Markets where selected-file actions live (L1).
 */
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import {
  BULK_TRANSCRIBE_LABEL,
  BULK_TRANSLATE_LABEL,
} from '@/components/flow/interviews-markets-labels';

export function MarketsBulkPaletteDialog({
  children,
  action,
}: {
  children: React.ReactNode;
  action: 'translate' | 'transcribe';
}) {
  const router = useRouter();
  useEffect(() => {
    const path = typeof window !== 'undefined' ? window.location.pathname : '';
    const match = /\/flow\/p\/([^/]+)/.exec(path);
    const projectId = match?.[1];
    if (projectId) {
      router.push(`/flow/p/${projectId}/interviews?section=markets&action=${action}`);
    }
  }, [action, router]);
  return (
    <span className="sr-only" data-markets-bulk={action}>
      {action === 'translate' ? BULK_TRANSLATE_LABEL : BULK_TRANSCRIBE_LABEL}
      {children}
    </span>
  );
}

export function BulkTranslatePaletteDialog({ children }: { children: React.ReactNode }) {
  return <MarketsBulkPaletteDialog action="translate">{children}</MarketsBulkPaletteDialog>;
}

export function BulkTranscribePaletteDialog({ children }: { children: React.ReactNode }) {
  return <MarketsBulkPaletteDialog action="transcribe">{children}</MarketsBulkPaletteDialog>;
}
