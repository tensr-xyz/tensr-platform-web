'use client';

import { useEffect, useState } from 'react';
import { flowJson } from '@/lib/flow-api';
import './also-in-interviews.css';

/** 4g Themes evidence: “Also in interviews x of N” for the selected code label. */
export function AlsoInInterviews({
  projectId,
  codeLabel,
}: {
  projectId?: string;
  codeLabel?: string;
}) {
  const [line, setLine] = useState('');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!projectId || !codeLabel?.trim()) {
      setLine('');
      setReady(false);
      return;
    }
    let cancelled = false;
    setReady(false);
    void flowJson<{ also_in_interviews?: string; text?: string }>(
      `/api/projects/${projectId}/interview-code-counts?code=${encodeURIComponent(codeLabel)}`
    )
      .then(page => {
        if (cancelled) return;
        setLine(String(page.also_in_interviews || page.text || ''));
        setReady(true);
      })
      .catch(() => {
        if (cancelled) return;
        setLine('');
        setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [projectId, codeLabel]);

  if (!projectId || !codeLabel?.trim() || !ready || !line) return null;

  return (
    <p className="also-in-interviews" data-testid="also-in-interviews">
      <span>Also in interviews</span>
      <span>{line}</span>
    </p>
  );
}
