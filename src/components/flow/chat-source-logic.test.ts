import type { ColumnValues } from './filters-panel-logic';
import {
  EMPTY_CHAT_SOURCE,
  chatSourceChips,
  chatSourceScopePayload,
  clearChatSources,
  findSourceColumn,
  toggleChatSideBySide,
  toggleChatSource,
} from './chat-source-logic';

function info(counts: Record<string, number>, labels?: Record<string, string>): ColumnValues {
  const values = Object.keys(counts);
  return {
    column: 'source_wave',
    values,
    counts,
    missing: 0,
    n: values.reduce((sum, value) => sum + counts[value], 0),
    value_labels: labels,
  };
}

describe('findSourceColumn (chat)', () => {
  it('finds the merge source column', () => {
    expect(findSourceColumn([{ name: 'q1' }, { name: 'source_wave' }])).toBe('source_wave');
  });
});

describe('chatSourceScopePayload', () => {
  it('is null for all sources without side by side', () => {
    expect(chatSourceScopePayload('source_wave', EMPTY_CHAT_SOURCE)).toBeNull();
    expect(chatSourceScopePayload('', { values: ['a'], sideBySide: false })).toBeNull();
  });

  it('sends picked sources', () => {
    expect(
      chatSourceScopePayload('source_wave', { values: ['wave_a', 'wave_c'], sideBySide: false })
    ).toEqual({
      column: 'source_wave',
      values: ['wave_a', 'wave_c'],
      side_by_side: false,
    });
  });

  it('sends side by side alone (all sources split)', () => {
    expect(chatSourceScopePayload('source_wave', { values: [], sideBySide: true })).toEqual({
      column: 'source_wave',
      values: [],
      side_by_side: true,
    });
  });
});

describe('toggle helpers', () => {
  it('adds and clears sources, and flips side by side', () => {
    const one = toggleChatSource(EMPTY_CHAT_SOURCE, 'w', 'a');
    expect(one.values).toEqual(['a']);
    const two = toggleChatSource(one, 'w', 'b');
    expect(two.values).toEqual(['a', 'b']);
    expect(clearChatSources(two).values).toEqual([]);
    expect(toggleChatSideBySide(EMPTY_CHAT_SOURCE).sideBySide).toBe(true);
    expect(toggleChatSideBySide({ values: ['a'], sideBySide: true }).sideBySide).toBe(false);
  });
});

describe('chatSourceChips', () => {
  it('marks the active picks and stays null for one source', () => {
    const chips = chatSourceChips(info({ a: 200, b: 200 }), 'source_wave', {
      values: ['b'],
      sideBySide: false,
    });
    expect(chips?.map(chip => [chip.label, chip.count, chip.active])).toEqual([
      ['a', 200, false],
      ['b', 200, true],
    ]);
    expect(chatSourceChips(info({ only: 10 }), 'w', EMPTY_CHAT_SOURCE)).toBeNull();
  });
});
