/** Overview Banner book card: count and Download wait until overview tables load. */
export function bannerBookCardView(args: { tablesLoaded: boolean; savedTotal: number }): {
  countLabel: string;
  downloadReady: boolean;
} {
  if (!args.tablesLoaded) {
    return { countLabel: 'Counting tables', downloadReady: false };
  }
  const n = Math.max(0, Math.floor(Number(args.savedTotal) || 0));
  return {
    countLabel: `${n} table${n === 1 ? '' : 's'}`,
    downloadReady: n > 0,
  };
}
