/**
 * TEN-130 C7: Overview Key findings should open with the same short story the
 * survey-pass job wrote on the Report "Key findings" page (above the numbered list).
 */

export type StoryPage = {
  title?: string | null;
  objects?: Array<{ kind?: string | null; text?: string | null } | null> | null;
};

export type StoryDocument = {
  pages?: Array<StoryPage | null> | null;
};

/** First prose block on the Key findings page — the story above "1. …". */
export function keyFindingsStoryFromDocument(document: StoryDocument | null | undefined): string {
  const pages = Array.isArray(document?.pages) ? document!.pages! : [];
  const page = pages.find(
    item =>
      String(item?.title || '')
        .trim()
        .toLowerCase() === 'key findings'
  );
  if (!page) return '';
  const body = (page.objects || [])
    .filter(obj => obj && String(obj.kind || '') === 'text')
    .map(obj => String(obj?.text || '').trim())
    .filter(Boolean)
    .join('\n\n')
    .trim();
  if (!body) return '';
  // Numbered findings start a new block ("1. …"); keep only the story above that.
  const story = body.split(/\n\n(?=\d+\.\s)/)[0]?.trim() || '';
  if (!story || /^\d+\.\s/.test(story)) return '';
  return story;
}
