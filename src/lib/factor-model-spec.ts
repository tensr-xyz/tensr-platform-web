/** One latent factor on the chosen indicators, in semopy syntax. */
export function factorModelSpec(columns: string[]): string {
  const names = columns.map(name => name.trim()).filter(Boolean);
  if (names.length < 2) return '';
  return `F1 =~ ${names.join(' + ')}`;
}

export function isGeneratedFactorSpec(spec: string, columns: string[]): boolean {
  const text = spec.trim();
  if (!text) return true;
  return text === factorModelSpec(columns);
}
