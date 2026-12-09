/** Translate open ends before coding (TEN-148 C3). */

export type TranslatePreviewRow = {
  row: number;
  original: string;
  language: string;
  translation: string;
};

export type TranslatePreview = {
  text_column: string;
  language_column?: string;
  translated_column?: string;
  rows?: TranslatePreviewRow[];
  summary?: {
    answered?: number;
    non_english?: number;
    languages?: string[];
  };
};

export function translateConfirmLabel(nonEnglish: number): string {
  if (nonEnglish <= 0) return 'Save translations';
  return `Translate ${nonEnglish} answer${nonEnglish === 1 ? '' : 's'}`;
}

export function translateRowCaption(row: TranslatePreviewRow): string {
  return `${row.language || 'Unknown'} · English alongside original`;
}
