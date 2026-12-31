import { forgetTableToOpen, pendingTableToOpen, rememberTableToOpen } from './pending-table-open';

describe('pending table open', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
  });

  it('keeps the chosen table across a second read, then clears it after that table opens', () => {
    rememberTableToOpen('file-b', 't61');
    expect(pendingTableToOpen('file-b')).toBe('t61');
    // A remount reads the same id. Clearing on the first read opened the first table.
    expect(pendingTableToOpen('file-b')).toBe('t61');
    forgetTableToOpen('file-b', 't59');
    expect(pendingTableToOpen('file-b')).toBe('t61');
    forgetTableToOpen('file-b', 't61');
    expect(pendingTableToOpen('file-b')).toBe('');
  });
});
