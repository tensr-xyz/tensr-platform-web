'use client';

/**
 * Live number chip with a portalled source-cell tip (TEN-149 C3).
 * CSS ::after tips are clipped by .report-editor-object { overflow: hidden },
 * so the tip renders into document.body on hover/focus.
 */
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export function LiveValueChip({
  tip,
  stale,
  children,
}: {
  tip: string;
  stale?: boolean;
  children: React.ReactNode;
}) {
  const tipId = useId();
  const chipRef = useRef<HTMLSpanElement | null>(null);
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ left: number; top: number } | null>(null);

  const place = useCallback(() => {
    const el = chipRef.current;
    if (!el || typeof el.getBoundingClientRect !== 'function') {
      setCoords({ left: 0, top: 0 });
      return;
    }
    const box = el.getBoundingClientRect();
    setCoords({
      left: box.left + box.width / 2,
      top: box.top - 8,
    });
  }, []);

  const show = useCallback(() => {
    place();
    setOpen(true);
  }, [place]);

  const hide = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!open) return;
    const onScroll = () => place();
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
    };
  }, [open, place]);

  const chip = (
    <span
      ref={chipRef}
      className="report-editor-live-value"
      data-stale={stale ? 'true' : undefined}
      data-source-tip={tip || undefined}
      tabIndex={tip ? 0 : undefined}
      aria-describedby={open && tip ? tipId : undefined}
      onMouseEnter={tip ? show : undefined}
      onMouseLeave={tip ? hide : undefined}
      onFocus={tip ? show : undefined}
      onBlur={tip ? hide : undefined}
    >
      {children}
    </span>
  );

  if (!tip || !open || !coords || typeof document === 'undefined') return chip;

  return (
    <>
      {chip}
      {createPortal(
        <span
          id={tipId}
          role="tooltip"
          className="report-editor-source-tip"
          style={{
            position: 'fixed',
            left: coords.left,
            top: coords.top,
            transform: 'translate(-50%, -100%)',
            pointerEvents: 'none',
          }}
        >
          {tip}
        </span>,
        document.body
      )}
    </>
  );
}
