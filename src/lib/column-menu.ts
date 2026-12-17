/** Keep the Responses column menu inside the window and let it scroll. */

export function columnMenuBox(
  x: number,
  y: number,
  viewport: { width: number; height: number }
): { left: number; top: number; maxHeight: number } {
  const margin = 8;
  const width = Math.max(1, viewport.width);
  const height = Math.max(1, viewport.height);
  const left = Math.min(Math.max(margin, x), Math.max(margin, width - 188));
  // Keep at least a short menu on screen when the click is near the bottom.
  const top = Math.min(Math.max(margin, y), Math.max(margin, height - margin - 120));
  return {
    left,
    top,
    maxHeight: Math.max(120, height - top - margin),
  };
}
