/**
 * One text-fit routine for slides, charts and report pages (TEN-294).
 *
 * Pipeline: measure → wrap → shrink toward a minimum font → truncate with an
 * ellipsis. Callers put `overflow` into a tooltip (canvas / SVG <title>) or a
 * slide note (PPTX) so nothing is lost when the frame cannot hold the full string.
 */

export const ELLIPSIS = '…';
export const DEFAULT_MIN_FONT_PT = 8;

export type TextFitResult = {
  text: string;
  fontSizePt: number;
  lines: string[];
  truncated: boolean;
  overflow: string;
  fullText: string;
};

/** Average glyph width as a fraction of em (sans metrics; mirrors API Helvetica bias). */
const AVG_CHAR_EM = 0.56;
const BOLD_CHAR_EM = 0.6;

export function measureTextWidth(text: string, sizePt: number, bold = false): number {
  const em = bold ? BOLD_CHAR_EM : AVG_CHAR_EM;
  return String(text || '').length * Math.max(1, sizePt) * em;
}

export function wrapTextLines(
  text: string,
  sizePt: number,
  widthPt: number,
  bold = false
): string[] {
  const width = Math.max(1, widthPt);
  const size = Math.max(1, sizePt);
  const lines: string[] = [];
  const paragraphs = String(text || '').split(/\n/) || [''];
  for (const paragraph of paragraphs) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines.push('');
      continue;
    }
    let current = '';
    for (let word of words) {
      const trial = current ? `${current} ${word}` : word;
      if (measureTextWidth(trial, size, bold) <= width) {
        current = trial;
        continue;
      }
      if (current) lines.push(current);
      while (measureTextWidth(word, size, bold) > width && word.length > 1) {
        let cut = word.length - 1;
        while (cut > 1 && measureTextWidth(word.slice(0, cut), size, bold) > width) {
          cut -= 1;
        }
        lines.push(word.slice(0, cut));
        word = word.slice(cut);
      }
      current = word;
    }
    if (current) lines.push(current);
  }
  return lines;
}

function lineHeightPt(sizePt: number, lineSpacing: number): number {
  return Math.max(1, sizePt * Math.max(1, lineSpacing));
}

function linesFit(lines: string[], sizePt: number, heightPt: number, lineSpacing: number): boolean {
  if (!lines.length) return true;
  return lines.length * lineHeightPt(sizePt, lineSpacing) <= Math.max(1, heightPt) + 0.01;
}

function truncateLinesToHeight(
  lines: string[],
  opts: {
    sizePt: number;
    widthPt: number;
    heightPt: number;
    lineSpacing: number;
    bold: boolean;
    ellipsis: string;
  }
): { lines: string[]; truncated: boolean } {
  if (!lines.length) return { lines: [], truncated: false };
  const lineH = lineHeightPt(opts.sizePt, opts.lineSpacing);
  const maxLines = Math.max(1, Math.floor(opts.heightPt / lineH));
  const allFit =
    lines.length <= maxLines &&
    lines.every(line => measureTextWidth(line, opts.sizePt, opts.bold) <= opts.widthPt + 0.01);
  if (allFit) return { lines: [...lines], truncated: false };

  const kept = lines.slice(0, maxLines);
  if (!kept.length) kept.push('');
  const suffix = opts.ellipsis || ELLIPSIS;
  let candidate = kept[kept.length - 1] || '';
  while (candidate && measureTextWidth(candidate + suffix, opts.sizePt, opts.bold) > opts.widthPt) {
    candidate = candidate.slice(0, -1);
  }
  kept[kept.length - 1] = candidate ? candidate + suffix : suffix;
  return { lines: kept, truncated: true };
}

export function fitText(
  text: string,
  opts: {
    widthPt: number;
    heightPt: number;
    maxFontPt: number;
    minFontPt?: number;
    lineSpacing?: number;
    bold?: boolean;
    ellipsis?: string;
  }
): TextFitResult {
  const full = String(text || '');
  const width = Math.max(1, opts.widthPt);
  const height = Math.max(1, opts.heightPt);
  const minPt = Math.min(opts.minFontPt ?? DEFAULT_MIN_FONT_PT, opts.maxFontPt);
  const maxPt = Math.max(minPt, opts.maxFontPt);
  const lineSpacing = opts.lineSpacing ?? 1.2;
  const bold = Boolean(opts.bold);
  const ellipsis = opts.ellipsis ?? ELLIPSIS;

  if (!full.trim()) {
    return {
      text: full,
      fontSizePt: maxPt,
      lines: [full],
      truncated: false,
      overflow: '',
      fullText: full,
    };
  }

  let size = maxPt;
  let fittedLines: string[] = [];
  let truncated = false;
  for (;;) {
    const wrapped = wrapTextLines(full, size, width, bold);
    if (linesFit(wrapped, size, height, lineSpacing)) {
      fittedLines = wrapped;
      truncated = false;
      break;
    }
    if (size <= minPt + 0.01) {
      const cut = truncateLinesToHeight(wrapped, {
        sizePt: size,
        widthPt: width,
        heightPt: height,
        lineSpacing,
        bold,
        ellipsis,
      });
      fittedLines = cut.lines;
      truncated = cut.truncated;
      size = minPt;
      break;
    }
    size = Math.max(minPt, size - 0.5);
  }

  return {
    text: fittedLines.join('\n'),
    fontSizePt: Math.round(size * 100) / 100,
    lines: fittedLines,
    truncated,
    overflow: truncated ? full : '',
    fullText: full,
  };
}

/** Single-line fit for titles, axis ticks, legends and data labels. */
export function fitLabel(
  text: string,
  opts: {
    widthPt: number;
    fontPt: number;
    minFontPt?: number;
    bold?: boolean;
    ellipsis?: string;
  }
): TextFitResult {
  return fitText(text, {
    widthPt: opts.widthPt,
    heightPt: lineHeightPt(opts.fontPt, 1),
    maxFontPt: opts.fontPt,
    minFontPt: opts.minFontPt ?? DEFAULT_MIN_FONT_PT,
    lineSpacing: 1,
    bold: opts.bold,
    ellipsis: opts.ellipsis,
  });
}

/** Convert a normalised 0–1 frame to content width/height in points. */
export function frameToPt(
  frame: { w?: number; h?: number } | null | undefined,
  opts?: { pageWidthIn?: number; pageHeightIn?: number; padPt?: number }
): { widthPt: number; heightPt: number } {
  const pageW = opts?.pageWidthIn ?? 13.333;
  const pageH = opts?.pageHeightIn ?? 7.5;
  const pad = opts?.padPt ?? 8;
  const w = Math.max(0.05, Number(frame?.w) || 0.4);
  const h = Math.max(0.05, Number(frame?.h) || 0.12);
  return {
    widthPt: Math.max(12, w * pageW * 72 - pad),
    heightPt: Math.max(12, h * pageH * 72 - pad),
  };
}
