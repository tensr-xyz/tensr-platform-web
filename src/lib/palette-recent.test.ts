import {
  PALETTE_RECENT_STORAGE_KEY,
  readRecentPaletteActions,
  recentPaletteItemsFromCatalog,
  recordRecentPaletteAction,
  recordRecentPaletteOp,
} from './palette-recent';

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key() {
      return null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

describe('palette recent actions', () => {
  it('stores newest first and dedupes by name', () => {
    const storage = memoryStorage();
    recordRecentPaletteAction('Frequencies', storage, 10);
    recordRecentPaletteAction('Descriptives', storage, 20);
    recordRecentPaletteAction('Frequencies', storage, 30);
    expect(readRecentPaletteActions(storage)).toEqual([
      { name: 'Frequencies', at: 30 },
      { name: 'Descriptives', at: 20 },
    ]);
    expect(storage.getItem(PALETTE_RECENT_STORAGE_KEY)).toContain('Frequencies');
  });

  it('resolves recent names against the catalog and skips retired ones', () => {
    const recent = [
      { name: 'Frequencies', at: 2 },
      { name: 'Retired Op', at: 1 },
      { name: 'Descriptives', at: 0 },
    ];
    const catalog = [{ name: 'Descriptives' }, { name: 'Frequencies' }];
    expect(recentPaletteItemsFromCatalog(recent, catalog).map(item => item.name)).toEqual([
      'Frequencies',
      'Descriptives',
    ]);
  });

  it('resolves op entries to menu items and shows an item once, newest first', () => {
    const storage = memoryStorage();
    recordRecentPaletteAction('Frequencies', storage, 1);
    recordRecentPaletteOp('descriptives', storage, 2);
    recordRecentPaletteOp('frequencies', storage, 3);
    recordRecentPaletteOp('retired_op', storage, 4);
    const catalog = [
      { name: 'Descriptives', analysisKey: 'descriptives' },
      { name: 'Frequencies', analysisKey: 'frequencies' },
      { name: 'Custom Tables' },
    ];
    expect(
      recentPaletteItemsFromCatalog(readRecentPaletteActions(storage), catalog).map(
        item => item.name
      )
    ).toEqual(['Frequencies', 'Descriptives']);
  });

  it('records ops from any entry point and caps the list', () => {
    const storage = memoryStorage();
    for (let i = 0; i < 12; i += 1) recordRecentPaletteOp(`op_${i}`, storage, i);
    recordRecentPaletteOp('  ', storage, 99);
    const rows = readRecentPaletteActions(storage);
    expect(rows).toHaveLength(8);
    expect(rows[0].name).toBe('op:op_11');
  });
});
