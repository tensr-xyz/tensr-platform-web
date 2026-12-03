import type { ReportFrame } from '@/lib/report-document';

/** Picture types a slide accepts from a file. Anything else is refused. */
export const IMAGE_FILE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'] as const;

/** Largest stored picture (as text). Keeps every save and export of the report small. */
export const MAX_STORED_IMAGE_CHARS = 600_000;

const LARGEST_SIDE_PX = 1600;

export function isAcceptedImageType(type: string): boolean {
  return (IMAGE_FILE_TYPES as readonly string[]).includes(String(type || '').toLowerCase());
}

export type ImageEncoding = {
  width: number;
  height: number;
  mime: 'image/png' | 'image/jpeg';
  quality: number;
};

/**
 * The ways to store a picture, best first: full size to start, then smaller and
 * more compressed until it fits. Pictures that can be see-through stay PNG on the
 * first try; photos go straight to JPEG. Never enlarges.
 */
export function planImageEncodings(width: number, height: number, type: string): ImageEncoding[] {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const sized = (largest: number) => {
    const scale = Math.min(1, largest / Math.max(w, h));
    return {
      width: Math.max(1, Math.round(w * scale)),
      height: Math.max(1, Math.round(h * scale)),
    };
  };
  const keepsTransparency = /png|gif|webp/i.test(type);
  const plan: ImageEncoding[] = [];
  if (keepsTransparency) plan.push({ ...sized(LARGEST_SIDE_PX), mime: 'image/png', quality: 1 });
  plan.push({ ...sized(LARGEST_SIDE_PX), mime: 'image/jpeg', quality: 0.85 });
  plan.push({ ...sized(1200), mime: 'image/jpeg', quality: 0.75 });
  plan.push({ ...sized(800), mime: 'image/jpeg', quality: 0.65 });
  return plan;
}

/** A stored picture must be an image written inline and small enough to keep. */
export function isStorablePicture(dataUrl: string): boolean {
  const text = String(dataUrl || '');
  return (
    text.length <= MAX_STORED_IMAGE_CHARS &&
    /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/=]+$/.test(text)
  );
}

/**
 * A frame that has the picture's own proportions, centred, and no bigger than
 * the given share of the page. `pageAspect` is page width over page height.
 */
export function frameForPicture(
  pictureWidth: number,
  pictureHeight: number,
  pageAspect = 16 / 9,
  limits = { w: 0.6, h: 0.7 }
): ReportFrame {
  const aspect = pictureWidth > 0 && pictureHeight > 0 ? pictureWidth / pictureHeight : pageAspect;
  // Width and height as shares of the page: w / h = aspect / pageAspect.
  const ratio = aspect / pageAspect;
  let w = limits.w;
  let h = w / ratio;
  if (h > limits.h) {
    h = limits.h;
    w = h * ratio;
  }
  const round = (n: number) => Math.round(n * 1000) / 1000;
  return { x: round((1 - w) / 2), y: round((1 - h) / 2), w: round(w), h: round(h) };
}

export type StoredPicture = { dataUrl: string; width: number; height: number };

/**
 * Read a picture file, shrink it and return it as a small inline image.
 * Resolves null when the file is not a picture or cannot be made small enough.
 */
export async function imageFileToDataUrl(file: File): Promise<StoredPicture | null> {
  if (!isAcceptedImageType(file.type)) return null;
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read that picture.'));
      el.src = objectUrl;
    });
    const width = image.naturalWidth || image.width;
    const height = image.naturalHeight || image.height;
    if (!width || !height) return null;
    for (const attempt of planImageEncodings(width, height, file.type)) {
      const canvas = document.createElement('canvas');
      canvas.width = attempt.width;
      canvas.height = attempt.height;
      const context = canvas.getContext('2d');
      if (!context) return null;
      if (attempt.mime === 'image/jpeg') {
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, attempt.width, attempt.height);
      }
      context.drawImage(image, 0, 0, attempt.width, attempt.height);
      const dataUrl = canvas.toDataURL(attempt.mime, attempt.quality);
      if (isStorablePicture(dataUrl)) return { dataUrl, width, height };
    }
    return null;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
