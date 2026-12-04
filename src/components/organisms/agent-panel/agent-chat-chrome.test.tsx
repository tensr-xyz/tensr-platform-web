import { render, screen } from '@testing-library/react';
import {
  AgentWorkingLabel,
  BuildingTableCard,
  CHAT_THREAD_CLOSE_BUTTON_CLASS,
  ChatThreadCloseButton,
  accumulateThinkingLines,
  isBuildingTableProgress,
  tablesSecondsLeft,
  visibleThinkingLines,
} from './agent-chat-chrome';

describe('agent chat chrome', () => {
  it('shows Working as pulsed text, not a primary caret', () => {
    const { container } = render(<AgentWorkingLabel />);
    const label = screen.getByText('Working');
    expect(label).toHaveClass('animate-pulse', 'text-muted-foreground');
    expect(label).not.toHaveClass('bg-primary');
    expect(container.querySelector('[aria-hidden]')).toBeNull();
  });

  it('TEN-191: detects big-table building progress for Paper 14b', () => {
    expect(isBuildingTableProgress(['Reading the request'])).toBe(false);
    expect(isBuildingTableProgress(['Loaded 4 of 1,501 columns'])).toBe(true);
    expect(isBuildingTableProgress(['Building the table', 'Counting weighted reach'])).toBe(true);
  });

  it('TEN-191: building card shows Loaded N of M and keep-working copy', () => {
    render(
      <BuildingTableCard
        lines={[
          'Building the table',
          'Loaded 4 of 1,501 columns',
          'Counting weighted reach, index vs total',
        ]}
        isStreaming
      />
    );
    expect(screen.getByTestId('building-table-card')).toBeInTheDocument();
    expect(screen.getByText('Building the table')).toBeInTheDocument();
    expect(screen.getByText(/Loaded 4 of 1,501 columns/)).toBeInTheDocument();
    expect(
      screen.getByText(/You can keep working\. The answer is written here when the numbers land\./)
    ).toBeInTheDocument();
  });

  it('hides planning progress once the result is on screen', () => {
    const lines = ['Planning the next step…'];
    expect(visibleThinkingLines(lines, { hasResult: false, isStreaming: true })).toEqual(lines);
    expect(visibleThinkingLines(lines, { hasResult: true, isStreaming: false })).toEqual([]);
  });

  it('TEN-269: building card is for in-flight scans only (Paper 14b)', () => {
    expect(isBuildingTableProgress(['Building the table', '42s · Still working…'])).toBe(true);
    expect(isBuildingTableProgress(['Building standout stats', 'Scanning questions'])).toBe(true);
    // Finished reply lines are not building progress.
    expect(
      isBuildingTableProgress([
        'Half of investors read the title, 2.7x the average',
        '28% are in the C-suite, 2.8x the average',
      ])
    ).toBe(false);
  });

  it('hides Working/schema progress after a chat-only answer finishes', () => {
    const lines = ['Working…', 'Reading dataset schema…', 'Computing the requested summary…'];
    expect(visibleThinkingLines(lines, { hasResult: false, isStreaming: true })).toEqual([
      'Reading dataset schema…',
      'Computing the requested summary…',
    ]);
    expect(visibleThinkingLines(lines, { hasResult: false, isStreaming: false })).toEqual([]);
  });

  it('drops the static Working… seed so only the pulse label remains', () => {
    expect(visibleThinkingLines(['Working…'], { hasResult: false, isStreaming: true })).toEqual([]);
    expect(visibleThinkingLines(['Working'], { hasResult: false, isStreaming: true })).toEqual([]);
  });

  it('accumulates distinct progress lines so the UI can paint each step', () => {
    const first = accumulateThinkingLines(undefined, 'Reading dataset schema…');
    const second = accumulateThinkingLines(first, 'Planning the next step…');
    const third = accumulateThinkingLines(second, 'Planning the next step…');
    expect(second).toEqual(['Reading dataset schema…', 'Planning the next step…']);
    expect(third).toEqual(second);
  });

  it('uses a pointer cursor on the chat-tab close control', () => {
    render(<ChatThreadCloseButton title="NBA recode" onClick={() => undefined} />);
    const button = screen.getByRole('button', { name: 'Close NBA recode' });
    expect(button).toHaveClass('cursor-pointer');
    expect(CHAT_THREAD_CLOSE_BUTTON_CLASS).toContain('cursor-pointer');
  });
});

describe('TEN-277: building card progress from the worker', () => {
  it.each([
    ['12 of 28 tables', '43%'],
    ['1 of 4 tables', '25%'],
    ['0 of 10 tables', '4%'],
    ['9 of 10 tables', '90%'],
  ])('shows "%s" and a bar that follows it', (progress, width) => {
    const { container } = render(
      <BuildingTableCard lines={['Building the table']} isStreaming progress={progress} />
    );
    expect(screen.getByText(new RegExp(progress))).toBeInTheDocument();
    expect(screen.queryByText(/usually under 30s/)).toBeNull();
    const bar = container.querySelector('[style*="width"]') as HTMLElement;
    expect(bar.style.width).toBe(width);
  });

  it('falls back to the elapsed hint when the worker has not reported', () => {
    render(<BuildingTableCard lines={['Building the table']} isStreaming progress="" />);
    expect(screen.getByText(/usually under 30s/)).toBeInTheDocument();
  });
});

describe('TEN-277: time left for a building book', () => {
  it.each([
    // first seen at 2 done, now 6 done after 40s: 10s a table, 14 left
    { first: { done: 2, at: 0 }, now: { done: 6, at: 40_000 }, total: 20, left: 140 },
    { first: { done: 0, at: 0 }, now: { done: 5, at: 10_000 }, total: 10, left: 10 },
    { first: { done: 1, at: 1_000 }, now: { done: 3, at: 7_000 }, total: 4, left: 3 },
  ])('estimates $left s', ({ first, now, total, left }) => {
    expect(tablesSecondsLeft(first, now, total)).toBe(left);
  });

  it.each([
    { first: null, now: { done: 4, at: 9 }, total: 10 },
    { first: { done: 3, at: 0 }, now: { done: 4, at: 9_000 }, total: 10 },
    { first: { done: 0, at: 0 }, now: { done: 10, at: 9_000 }, total: 10 },
    { first: { done: 0, at: 5 }, now: { done: 4, at: 5 }, total: 10 },
  ])('gives no guess on too little evidence %#', ({ first, now, total }) => {
    expect(tablesSecondsLeft(first, now, total)).toBeNull();
  });

  it('shows the estimate once tables are landing, not before', () => {
    let clock = 1_000_000;
    const spy = jest.spyOn(Date, 'now').mockImplementation(() => clock);
    const lines = ['Building the table'];
    const { rerender } = render(
      <BuildingTableCard lines={lines} isStreaming progress="1 of 10 tables" />
    );
    expect(screen.queryByText(/left/)).toBeNull();
    clock += 20_000;
    rerender(<BuildingTableCard lines={lines} isStreaming progress="5 of 10 tables" />);
    expect(screen.getByText(/5 of 10 tables.*about 25s left/)).toBeInTheDocument();
    spy.mockRestore();
  });
});

describe('TEN-269: a whole-file scan is named and counted, not "the table"', () => {
  it.each([
    ['Scanning 48 of 155 questions', '31%'],
    ['Scanning 3 of 12 questions', '25%'],
    ['Checking 12 of 36 strongest answers', '33%'],
  ])('shows "%s" under a standout title', (progress, width) => {
    const { container } = render(
      <BuildingTableCard
        lines={['Reading the request', 'Building the table']}
        isStreaming
        progress={progress}
        kind="standout"
      />
    );
    expect(screen.getByText('Building standout stats')).toBeInTheDocument();
    expect(screen.getByText(new RegExp(progress))).toBeInTheDocument();
    expect(screen.queryByText(/usually under 30s/)).toBeNull();
    const bar = container.querySelector('[style*="width"]') as HTMLElement;
    expect(bar.style.width).toBe(width);
  });

  it.each([['Looking up variables'], ['Reading the request', 'Still working…'], ['Counting']])(
    'says what it is doing, never "usually under 30s", before a count arrives (%#)',
    (...lines) => {
      render(<BuildingTableCard lines={lines} isStreaming progress="" kind="standout" />);
      expect(screen.getByText(/Scanning every question/)).toBeInTheDocument();
      expect(screen.queryByText(/usually under 30s/)).toBeNull();
      expect(screen.queryByText('Building the table')).toBeNull();
    }
  );

  it('keeps the table wording for a table build', () => {
    render(<BuildingTableCard lines={['Looking up variables']} isStreaming progress="" />);
    expect(screen.getByText('Building the table')).toBeInTheDocument();
    expect(screen.getByText(/usually under 30s/)).toBeInTheDocument();
  });
});
