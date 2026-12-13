/**
 * TEN-149 C3: live value binding provenance labels (filter, segment, when).
 */
import {
  liveValueCellLabel,
  liveValueComputedWhenLabel,
  liveValueFilterLabel,
  liveValueSegmentLabel,
  stampLiveValueBindingMeta,
} from './live-value-binding-meta';
import { ensureLiveRunWordGaps, type TextBinding, type TextRun } from './report-document';

const CELL: TextBinding = {
  kind: 'cell',
  sourceObjectId: null,
  runId: 'run-1',
  pinId: null,
  tableSpecId: null,
  rowKey: 'Brand',
  colKey: 'Total',
  stat: 'percent',
  template: null,
  prefix: null,
  suffix: null,
  stale: false,
  reason: null,
  auto: false,
  fingerprint: null,
};

describe('live value binding meta (TEN-149 C3)', () => {
  it.each([
    { name: 'everyone', filter: [], want: 'Everyone' },
    {
      name: 'one answer',
      filter: [{ column: 'role', label: 'Role', answers: [{ value: '1', label: 'Leaders' }] }],
      want: 'Leaders',
    },
    {
      name: 'held-out place',
      filter: [
        { column: 'place', label: 'Place', answers: [{ value: 'UK', label: 'United Kingdom' }] },
      ],
      want: 'United Kingdom',
    },
  ])('filter label: $name', ({ filter, want }) => {
    expect(liveValueFilterLabel(filter)).toBe(want);
  });

  it.each([
    { name: 'empty', segment: '', want: 'All segments' },
    { name: 'net', segment: 'Leaders [NET]', want: 'Leaders [NET]' },
    { name: 'held-out', segment: 'North', want: 'North' },
  ])('segment label: $name', ({ segment, want }) => {
    expect(liveValueSegmentLabel(segment)).toBe(want);
  });

  it.each([
    { name: 'cell', binding: CELL, want: 'Brand · Total' },
    {
      name: 'base',
      binding: { ...CELL, kind: 'sample_size' as const, rowKey: null, colKey: null },
      want: 'Base',
    },
    {
      name: 'col only',
      binding: { ...CELL, rowKey: null, colKey: 'Total' },
      want: 'Total',
    },
  ])('cell label: $name', ({ binding, want }) => {
    expect(liveValueCellLabel(binding)).toBe(want);
  });

  it('stamps table, cell, filter, segment and when', () => {
    const meta = stampLiveValueBindingMeta({
      tableLabel: 'T6 · Reach',
      binding: CELL,
      filter: [{ column: 'role', label: 'Role', answers: [{ value: '1', label: 'Selected' }] }],
      segmentLabel: 'Leaders [NET]',
      now: new Date('2026-12-13T12:00:00.000Z'),
    });
    expect(meta.tableLabel).toBe('T6 · Reach');
    expect(meta.cellLabel).toBe('Brand · Total');
    expect(meta.filterLabel).toMatch(/Selected|Role/);
    expect(meta.segmentLabel).toBe('Leaders [NET]');
    expect(meta.computedAt).toBe('2026-12-13T12:00:00.000Z');
  });

  it.each([
    { name: 'missing', iso: '', want: 'Not computed yet' },
    {
      name: 'just now',
      iso: new Date().toISOString(),
      want: 'Just now',
    },
  ])('computed when: $name', ({ iso, want }) => {
    expect(liveValueComputedWhenLabel(iso)).toBe(want);
  });
});

describe('ensureLiveRunWordGaps (TEN-149 C3 spaces)', () => {
  it.each([
    {
      name: 'Top14.2%two',
      runs: [
        { text: 'Top', binding: null },
        { text: '14.2%', binding: CELL },
        { text: 'two box is among', binding: null },
      ] as TextRun[],
      want: 'Top 14.2% two box is among',
    },
    {
      name: 'already spaced',
      runs: [
        { text: 'Top ', binding: null },
        { text: '14.2%', binding: CELL },
        { text: ' two box', binding: null },
      ] as TextRun[],
      want: 'Top 14.2% two box',
    },
    {
      name: 'held-out Reach9.1%among',
      runs: [
        { text: 'Reach', binding: null },
        { text: '9.1%', binding: { ...CELL, rowKey: 'Other' } },
        { text: 'among readers', binding: null },
      ] as TextRun[],
      want: 'Reach 9.1% among readers',
    },
  ])('heals $name', ({ runs, want }) => {
    const healed = ensureLiveRunWordGaps(
      runs.map(run => ({
        text: run.text,
        bold: false,
        italic: false,
        underline: false,
        strikethrough: false,
        color: null,
        fontFamily: null,
        fontSizePt: null,
        href: null,
        binding: run.binding,
      }))
    );
    expect(healed.map(run => run.text).join('')).toBe(want);
  });
});
