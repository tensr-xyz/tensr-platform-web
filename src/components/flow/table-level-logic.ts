/**
 * Level row on Tables / Responses for a file with a confirmed loop (Paper
 * "TEN-257 · Tables · Loop level" / "TEN-257 · Responses · Loop level"):
 * respondents (one row each) or a brand/item loop (one row per respondent per item).
 */
export type LoopLevelOption = {
  id: string;
  label: string;
  /** Plain caption: "400 respondents" or "1,200 rows from 400 respondents". */
  caption: string;
};

export type ConfirmedLoop = {
  id?: string;
  item_title?: string | null;
  items?: string[] | null;
  status?: string | null;
};

/** Confirmed loops only; proposals stay off the Level control until confirmed. */
export function confirmedLoopLevels(
  loops: ConfirmedLoop[] | null | undefined,
  respondentCount: number | null | undefined
): LoopLevelOption[] {
  const confirmed = (loops || []).filter(
    loop =>
      loop && String(loop.status || 'confirmed') === 'confirmed' && String(loop.id || '').trim()
  );
  if (!confirmed.length) return [];
  const respondents = Math.max(0, Number(respondentCount) || 0);
  const people =
    respondents > 0
      ? `${respondents.toLocaleString('en-US')} respondent${respondents === 1 ? '' : 's'}`
      : 'one row each';
  const options: LoopLevelOption[] = [
    {
      id: 'respondent',
      label: 'Respondents',
      caption: respondents > 0 ? people : 'One row per respondent',
    },
  ];
  for (const loop of confirmed) {
    const title = String(loop.item_title || 'Brand').trim() || 'Brand';
    const items = Array.isArray(loop.items) ? loop.items.filter(Boolean) : [];
    const rows = respondents > 0 && items.length ? respondents * items.length : 0;
    const caption =
      rows > 0
        ? `${rows.toLocaleString('en-US')} rows from ${people}`
        : `One row per respondent per ${title.toLowerCase()}`;
    options.push({
      id: String(loop.id),
      label: title,
      caption,
    });
  }
  return options;
}

/** Active level for the request body: omit respondent so the API stays on people. */
export function tableLevelForRequest(level: string | null | undefined): string | undefined {
  const cleaned = String(level || '').trim();
  if (!cleaned || cleaned === 'respondent') return undefined;
  return cleaned;
}

/** Caption under the Level chips for the active pick. */
export function tableLevelCaption(
  options: LoopLevelOption[],
  level: string | null | undefined
): string {
  if (!options.length) return '';
  const cleaned = String(level || 'respondent').trim() || 'respondent';
  const match = options.find(option => option.id === cleaned) || options[0];
  return match.caption;
}
