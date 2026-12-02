'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  adoptProjectOutputStyle,
  loadOutputStyle,
  OUTPUT_PREFERENCES_EVENT,
  saveProjectOutputStyle,
} from '@/lib/output-preferences';
import type { OutputStyleId } from '@/lib/output-styles';

/** The academic style for a project, kept in step with changes made elsewhere on the screen. */
export function useOutputStyle(
  projectId?: string | null,
  serverStyle?: unknown
): [OutputStyleId, (id: OutputStyleId) => void] {
  const [style, setStyle] = useState<OutputStyleId>(() => loadOutputStyle(projectId));
  useEffect(() => {
    if (projectId && serverStyle) adoptProjectOutputStyle(projectId, serverStyle);
  }, [projectId, serverStyle]);
  useEffect(() => {
    const apply = () => setStyle(loadOutputStyle(projectId));
    apply();
    window.addEventListener(OUTPUT_PREFERENCES_EVENT, apply);
    return () => window.removeEventListener(OUTPUT_PREFERENCES_EVENT, apply);
  }, [projectId]);
  const choose = useCallback(
    (id: OutputStyleId) => {
      saveProjectOutputStyle(id, projectId);
      setStyle(id);
    },
    [projectId]
  );
  return [style, choose];
}
