'use client';

import { useEffect, useRef, useState } from 'react';
import { flowFetch } from '@/lib/flow-api';

export function interviewClockSeconds(value?: string | null): number | null {
  const parts = String(value || '')
    .trim()
    .split(':')
    .map(part => Number(part));
  if (!parts.length || parts.some(part => !Number.isFinite(part))) return null;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 1) return parts[0];
  return null;
}

export function InterviewsMediaPlayer({
  projectId,
  interviewId,
  hasMedia,
  seekSeconds,
  playNonce = 0,
}: {
  projectId: string;
  interviewId: string;
  hasMedia: boolean;
  seekSeconds?: number | null;
  playNonce?: number;
}) {
  const mediaRef = useRef<HTMLAudioElement | HTMLVideoElement | null>(null);
  const [src, setSrc] = useState('');
  const [kind, setKind] = useState<'audio' | 'video'>('audio');
  const [missing, setMissing] = useState(!hasMedia);

  useEffect(() => {
    let objectUrl = '';
    let cancelled = false;
    setSrc('');
    setMissing(!hasMedia);
    if (!hasMedia || !interviewId) return undefined;
    void Promise.resolve(flowFetch(`/api/projects/${projectId}/interviews/${interviewId}/media`))
      .then(async response => {
        if (!response?.ok) throw new Error('No recording');
        const type =
          typeof response.headers?.get === 'function'
            ? response.headers.get('content-type') || ''
            : '';
        if (type.includes('application/json')) {
          const body = (await response.json()) as { url?: string; content_type?: string };
          const url = String(body.url || '').trim();
          if (!url) throw new Error('No recording');
          if (cancelled) return;
          setKind(String(body.content_type || '').startsWith('video/') ? 'video' : 'audio');
          setSrc(url);
          setMissing(false);
          return;
        }
        const blob = await response.blob();
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setKind(blob.type.startsWith('video/') ? 'video' : 'audio');
        setSrc(objectUrl);
        setMissing(false);
      })
      .catch(() => {
        if (!cancelled) setMissing(true);
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [hasMedia, interviewId, projectId]);

  useEffect(() => {
    const node = mediaRef.current;
    if (!node || seekSeconds == null || !Number.isFinite(seekSeconds)) return;
    node.currentTime = Math.max(0, seekSeconds);
    if (playNonce > 0) {
      const played = node.play();
      if (played && typeof played.catch === 'function') void played.catch(() => undefined);
    }
  }, [playNonce, seekSeconds, src]);

  if (missing || !src) {
    return (
      <span className="interviews-player" data-testid="interviews-player">
        {hasMedia && !missing ? 'Opening recording' : 'No recording'}
      </span>
    );
  }

  if (kind === 'video') {
    return (
      <video
        ref={node => {
          mediaRef.current = node;
        }}
        className="interviews-player"
        data-testid="interviews-player"
        src={src}
        controls
        preload="metadata"
      />
    );
  }

  return (
    <audio
      ref={node => {
        mediaRef.current = node;
      }}
      className="interviews-player"
      data-testid="interviews-player"
      src={src}
      controls
      preload="metadata"
    />
  );
}
