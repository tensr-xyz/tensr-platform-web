/** Text encodings the Add data picker offers when a file is not UTF-8 (TEN-160 C1). */

export type TextEncodingOption = {
  id: string;
  label: string;
  hint: string;
};

/** Choices shown in the encoding picker. Detected encoding is listed first when known. */
export const TEXT_ENCODING_OPTIONS: TextEncodingOption[] = [
  { id: 'utf-8', label: 'UTF-8', hint: 'Use when the file was saved as UTF-8' },
  {
    id: 'cp1252',
    label: 'Windows-1252 (Western)',
    hint: 'Excel on Windows; curly quotes and dashes',
  },
  {
    id: 'latin-1',
    label: 'Latin-1 / ISO-8859-1',
    hint: 'Older European exports',
  },
  { id: 'utf-16', label: 'UTF-16', hint: 'Excel “Unicode Text”' },
  { id: 'utf-16-le', label: 'UTF-16 LE', hint: 'Little-endian Unicode text' },
  { id: 'utf-16-be', label: 'UTF-16 BE', hint: 'Big-endian Unicode text' },
];

const TEXT_SUFFIXES = new Set(['csv', 'tsv', 'tab', 'txt', 'dat']);

export function isDelimitedTextUpload(name: string): boolean {
  const ext = name.split('.').pop()?.toLowerCase() || '';
  return TEXT_SUFFIXES.has(ext);
}

/** Detect encoding from the first bytes (BOM and UTF-8 validity). Mirrors the API sniff. */
export function detectTextEncoding(bytes: Uint8Array): string {
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return 'utf-8-sig';
  }
  if (
    bytes.length >= 4 &&
    ((bytes[0] === 0xff && bytes[1] === 0xfe && bytes[2] === 0x00 && bytes[3] === 0x00) ||
      (bytes[0] === 0x00 && bytes[1] === 0x00 && bytes[2] === 0xfe && bytes[3] === 0xff))
  ) {
    return 'utf-32';
  }
  if (
    bytes.length >= 2 &&
    ((bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0xfe && bytes[1] === 0xff))
  ) {
    return 'utf-16';
  }
  const sample = bytes.subarray(0, Math.min(bytes.length, 8192));
  let zeros = 0;
  for (let i = 0; i < sample.length; i += 1) if (sample[i] === 0) zeros += 1;
  if (zeros >= Math.max(2, Math.floor(sample.length / 8))) {
    let even = 0;
    let odd = 0;
    for (let i = 0; i < sample.length; i += 2) if (sample[i] === 0) even += 1;
    for (let i = 1; i < sample.length; i += 2) if (sample[i] === 0) odd += 1;
    return even > odd ? 'utf-16-be' : 'utf-16-le';
  }
  if (looksLikeUtf8(sample) && (bytes.length > sample.length || looksLikeUtf8(bytes))) {
    return 'utf-8';
  }
  // Not UTF-8 — prefer Windows-1252 (Excel on Windows) over Latin-1.
  return 'cp1252';
}

/** Strict UTF-8 byte check (works in browsers and Jest without TextDecoder). */
function looksLikeUtf8(bytes: Uint8Array): boolean {
  let i = 0;
  while (i < bytes.length) {
    const b = bytes[i]!;
    if (b <= 0x7f) {
      i += 1;
      continue;
    }
    let need = 0;
    if (b >= 0xc2 && b <= 0xdf) need = 1;
    else if (b >= 0xe0 && b <= 0xef) need = 2;
    else if (b >= 0xf0 && b <= 0xf4) need = 3;
    else return false;
    if (i + need >= bytes.length) return false;
    for (let j = 1; j <= need; j += 1) {
      const c = bytes[i + j]!;
      if (c < 0x80 || c > 0xbf) return false;
    }
    i += need + 1;
  }
  return true;
}

export function isUtf8Family(encoding: string): boolean {
  const id = encoding.toLowerCase();
  return id === 'utf-8' || id === 'utf-8-sig';
}

/** True when Add data should show the encoding picker before uploading. */
export function needsEncodingPicker(name: string, bytes: Uint8Array): boolean {
  if (!isDelimitedTextUpload(name)) return false;
  return !isUtf8Family(detectTextEncoding(bytes));
}

export function labelForEncoding(encoding: string): string {
  const id = encoding.toLowerCase();
  const hit = TEXT_ENCODING_OPTIONS.find(option => option.id === id);
  if (hit) return hit.label;
  if (id === 'utf-8-sig') return 'UTF-8 (with mark)';
  if (id === 'cp1252') return 'Windows-1252 (Western)';
  return encoding;
}

/** Options with the detected encoding first so the picker defaults sensibly. */
export function encodingOptionsFor(detected: string): TextEncodingOption[] {
  const id = detected.toLowerCase() === 'utf-8-sig' ? 'utf-8' : detected.toLowerCase();
  const primary = TEXT_ENCODING_OPTIONS.find(option => option.id === id);
  const rest = TEXT_ENCODING_OPTIONS.filter(option => option.id !== (primary?.id || id));
  if (primary) return [primary, ...rest];
  return [
    { id, label: labelForEncoding(detected), hint: 'Detected from the file' },
    ...TEXT_ENCODING_OPTIONS,
  ];
}

export async function readFileHead(file: File, bytes = 65536): Promise<Uint8Array> {
  const slice = file.slice(0, bytes);
  const buffer = await slice.arrayBuffer();
  return new Uint8Array(buffer);
}
