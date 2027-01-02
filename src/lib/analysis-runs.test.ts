import {
  analysisEnvelopeFromStoredRun,
  attachStoredRuns,
  canRevealConsumedRows,
  displayedProvenance,
  formatRunLabel,
  normalizeAnalysisRunSummary,
  savedRunDisplayTitle,
  normalizeStoredAnalysisRun,
  provenanceBannerText,
  provenanceTraceState,
  storedRunIdToHydrate,
  R_CHECK_POLL_LIMIT,
  R_CHECK_STILL_AFTER,
  rCheckPhase,
  rSyntaxBadgeText,
  sourceRowsUsedLabel,
} from './analysis-runs';
import type { StoredAnalysisRun } from './analysis-runs';

describe('attachStoredRuns', () => {
  it('TEN-192: rebuilds a pending summary from the finished report answer', () => {
    const runs: StoredAnalysisRun[] = [
      {
        id: 'run-banner',
        dataset_id: '11111111-1111-4111-8111-111111111111',
        op: 'banner_table',
        created_at: '2026-01-01T00:00:00.000Z',
        status: 'complete',
        result: {
          title: 'Reach of FT, WSJ and NYT among US institutional investors',
          letter_test:
            'Column proportions test at 95%. A letter marks a value significantly higher than that column.',
          banner_columns: [{ id: 'aud', label: 'US institutional investors' }],
          rows: [],
          cells: [],
        },
        report: {
          answer: 'FT leads at 21.3% (1,029.1 thousand).',
          answer_from_result: true,
          meta: { title: 'Reach of FT, WSJ and NYT among US institutional investors' },
        } as StoredAnalysisRun['report'],
      },
    ];
    const attached = attachStoredRuns(
      [
        {
          procedure: 'banner_table',
          run_id: 'run-banner',
          summary: { line: 'Current status: pending…', pending: true },
          result: { run_id: 'run-banner', pending: true },
        },
      ],
      runs
    ) as Array<Record<string, unknown>>;
    const summary = attached[0].summary as Record<string, unknown>;
    expect(summary.pending).toBe(false);
    expect(String(summary.line)).toContain('21.3%');
    expect(String(summary.letter_test)).toContain('higher');
    expect(String(summary.title)).toContain('Reach of');
  });
  it('TEN-292: a stored ANOVA run keeps the finding title, not One-Way ANOVA', () => {
    const finding = 'Weighted F(2, 237) = 12.098, p < .001, η² = 0.093, unlikely';
    const runs: StoredAnalysisRun[] = [
      {
        id: 'run-anova',
        dataset_id: '11111111-1111-4111-8111-111111111111',
        op: 'anova_oneway',
        created_at: '2026-01-01T00:00:00.000Z',
        status: 'complete',
        result: { f_statistic: 12.098 },
        report: {
          answer:
            'Monthly spend differs by Age band. Monthly spend by Age band: Weighted F(2, 237) = 12.098, p < .001, unlikely to be chance.',
          answer_from_result: true,
          meta: { title: 'One-Way ANOVA' },
        } as StoredAnalysisRun['report'],
      },
    ];
    const attached = attachStoredRuns(
      [
        {
          procedure: 'anova_oneway',
          run_id: 'run-anova',
          summary: { title: finding, line: finding },
          result: { run_id: 'run-anova' },
        },
      ],
      runs
    ) as Array<Record<string, unknown>>;
    const summary = attached[0].summary as Record<string, unknown>;
    expect(String(summary.title)).toBe(finding);
    expect(String(summary.title)).not.toBe('One-Way ANOVA');
  });
});

describe('normalizeAnalysisRunSummary', () => {
  it('keeps the stored title and does not invent a report', () => {
    const row = normalizeAnalysisRunSummary({
      id: 'run-summary',
      dataset_id: '11111111-1111-4111-8111-111111111111',
      title: 'Q7, gender, age × source_wave',
      op: 'banner_table',
      created_at: '2026-01-01T00:00:00.000Z',
      status: 'complete',
    });
    expect(row).toEqual({
      id: 'run-summary',
      dataset_id: '11111111-1111-4111-8111-111111111111',
      op: 'banner_table',
      created_at: '2026-01-01T00:00:00.000Z',
      title: 'Q7, gender, age × source_wave',
      status: 'complete',
    });
    expect(formatRunLabel(row!)).toBe('Q7, gender, age × source_wave');
  });
});

describe('savedRunDisplayTitle', () => {
  it('keeps the banner cross and skips the procedure name', () => {
    expect(
      savedRunDisplayTitle('banner_table', {
        meta: { title: 'Q7, gender × source_wave', subtitle: 'Q7 by source_wave' },
      })
    ).toBe('Q7, gender × source_wave');
    expect(
      savedRunDisplayTitle('banner_table', {
        meta: { title: 'banner table', subtitle: 'Q7 by source_wave' },
      })
    ).toBe('Q7 by source_wave');
  });
});

describe('normalizeStoredAnalysisRun', () => {
  it('keeps a stored report so removed analysis types still open', () => {
    const run = normalizeStoredAnalysisRun({
      id: 'run-1',
      dataset_id: '11111111-1111-4111-8111-111111111111',
      op: 'mcnemar',
      created_at: '2026-01-01T00:00:00.000Z',
      report: {
        meta: {
          analysis_key: 'mcnemar',
          title: 'McNemar Test',
          subtitle: 'a × b',
          generated_at: '2026-01-01T00:00:00.000Z',
          rows_dataset: 40,
        },
        summary: 'Paired proportions differed.',
        metrics: [],
        tables: [{ id: 't', title: 'McNemar', columns: ['χ²'], rows: [['4.2']] }],
        trust: { notes: [], warnings: [] },
      },
      result: { chi2: 4.2 },
    });
    expect(run?.report.summary).toBe('Paired proportions differed.');
    expect(run?.report.tables[0].rows[0][0]).toBe('4.2');
  });
  it('does not drop a live run that has no report payload', () => {
    const run = normalizeStoredAnalysisRun({
      id: 'run-2',
      dataset_id: '11111111-1111-4111-8111-111111111111',
      op: 'mcnemar',
      created_at: '2026-01-01T00:00:00.000Z',
      result: {},
    });
    expect(run).not.toBeNull();
    expect(run?.report.meta.title).toMatch(/McNemar/);
    expect(run?.report.summary).toMatch(/no stored report/);
  });
  it('keeps stored provenance so reopen can print the three-state', () => {
    const run = normalizeStoredAnalysisRun({
      id: 'run-3',
      dataset_id: '11111111-1111-4111-8111-111111111111',
      op: 'anova_oneway',
      created_at: '2026-01-01T00:00:00.000Z',
      report: {
        meta: {
          analysis_key: 'anova_oneway',
          title: 'One-Way ANOVA',
          subtitle: '',
          generated_at: '2026-01-01T00:00:00.000Z',
          rows_dataset: 10,
        },
        summary: 'Groups differed.',
        metrics: [],
        tables: [],
        trust: { notes: [], warnings: [] },
      },
      result: {},
      provenance: { provenance_unavailable: 'multi_origin' },
    });
    expect(run?.provenance).toEqual({ provenance_unavailable: 'multi_origin' });
  });
});

describe('provenanceTraceState', () => {
  it('treats missing provenance as unknown, not complete', () => {
    expect(provenanceTraceState(undefined)).toEqual({ kind: 'unknown' });
    expect(provenanceTraceState(null)).toEqual({ kind: 'unknown' });
    expect(provenanceTraceState({})).toEqual({ kind: 'unknown' });
  });
  it('stamps unavailable with the stored reason', () => {
    expect(provenanceTraceState({ provenance_unavailable: 'multi_origin' })).toEqual({
      kind: 'unavailable',
      reason: 'multi_origin',
    });
    expect(
      provenanceTraceState({
        provenance_scope: 'per_origin',
        origin_bitsets: { en: { hit_count: 2 }, fr: { hit_count: 1 } },
      })
    ).toEqual({ kind: 'complete' });
  });
  it('is complete only with a bitset and no misses', () => {
    expect(provenanceTraceState({ row_uid_bitset: 'BQ==', row_uid_bitset_miss_count: 0 })).toEqual({
      kind: 'complete',
    });
  });
});

describe('provenanceBannerText', () => {
  it('prints the Stage 3 unknown sentence', () => {
    expect(provenanceBannerText({ kind: 'unknown' })).toBe(
      'Traceability unknown. This run has no stored provenance. Numbers cannot be traced to the rows they came from.'
    );
  });
  it('prints unavailable with the reason, distinct from unknown', () => {
    expect(provenanceBannerText({ kind: 'unavailable', reason: 'multi_origin' })).toBe(
      'This table combines more than one file. Some rows are not cited against a source file, so the trace is incomplete.'
    );
  });
  it('is silent when the bitset is complete', () => {
    expect(provenanceBannerText({ kind: 'complete' })).toBeNull();
  });
});

describe('canRevealConsumedRows', () => {
  it('is complete-only', () => {
    expect(canRevealConsumedRows(undefined)).toBe(false);
    expect(canRevealConsumedRows({ provenance_unavailable: 'multi_origin' })).toBe(false);
    expect(canRevealConsumedRows({ row_uid_bitset: 'BQ==', row_uid_bitset_miss_count: 0 })).toBe(
      true
    );
  });
});

describe('sourceRowsUsedLabel', () => {
  it('prints the analysis base once', () => {
    expect(sourceRowsUsedLabel({ rows_used: 504, rows_total: 505 })).toBe('Base 504');
    expect(sourceRowsUsedLabel(undefined)).toBeNull();
  });
});

describe('analysisEnvelopeFromStoredRun', () => {
  it('keeps the stored provenance, including a derived dataset and its parent', () => {
    const stored = {
      id: 'run-derived',
      dataset_id: 'dcc32017',
      op: 'descriptives',
      created_at: '2026-10-20T00:00:00.000Z',
      report: { meta: { title: 'Descriptives' } },
      result: { statistics_block: { 'N Valid': 258, 'N Missing': 42 } },
      provenance: {
        dataset_id: 'dcc32017',
        parent_dataset_id: 'fc7decc1',
        row_uid_bitset: 'BQ==',
        row_uid_bitset_miss_count: 0,
      },
      body: { columns: ['Q1_top2'] },
    } as StoredAnalysisRun;
    const envelope = analysisEnvelopeFromStoredRun(stored, { ok: true });
    expect(envelope.provenance).toEqual(stored.provenance);
    expect(envelope.run_id).toBe('run-derived');
    expect(provenanceTraceState(envelope.provenance).kind).toBe('complete');
  });
  it('uses the stamp on the stored result when the wrapper has none', () => {
    const stamp = {
      dataset_id: 'child',
      parent_dataset_id: 'parent',
      row_uid_bitset: 'BQ==',
      row_uid_bitset_miss_count: 0,
    };
    expect(displayedProvenance({}, { provenance: stamp })).toEqual(stamp);
    expect(displayedProvenance([stamp])).toEqual(stamp);
    expect(provenanceTraceState(displayedProvenance({}, { provenance: stamp })).kind).toBe(
      'complete'
    );
    const run = normalizeStoredAnalysisRun({
      id: 'run-freq',
      dataset_id: 'child',
      op: 'frequencies',
      created_at: '2026-10-21T00:00:00.000Z',
      report: { meta: { title: 'Frequency table' } },
      result: { provenance: stamp },
    });
    expect(run?.provenance).toEqual(stamp);
  });
});

describe('storedRunIdToHydrate', () => {
  it('loads a frequencies stream that names the procedure instead of run_analysis', () => {
    expect(
      storedRunIdToHydrate({
        name: 'frequencies',
        analysis_type: 'frequencies',
        run_id: 'run-freq',
      })
    ).toBe('run-freq');
    expect(
      storedRunIdToHydrate({
        name: 'run_analysis',
        run_id: 'run-1',
        result: { result: { ok: true } },
      })
    ).toBeNull();
    expect(storedRunIdToHydrate({ name: 'run_analysis', run_id: 'run-1' })).toBe('run-1');
    expect(
      storedRunIdToHydrate({
        name: 'run_analysis',
        result: { run_id: 'run-nested' },
      })
    ).toBe('run-nested');
    expect(
      storedRunIdToHydrate({
        name: 'frequencies',
        run_id: 'run-named',
      })
    ).toBe('run-named');
    expect(
      storedRunIdToHydrate({
        name: 'ask_clarifying_question',
        run_id: 'run-question',
      })
    ).toBeNull();
  });
});

describe('rSyntaxBadgeText', () => {
  it('treats a missing stamp as unknown, not verified', () => {
    expect(rSyntaxBadgeText(undefined).kind).toBe('unknown');
    expect(rSyntaxBadgeText(undefined).text).toMatch(/unknown/i);
  });
  it('keeps verified, verified_in_ci, and not_verified distinct', () => {
    expect(rSyntaxBadgeText({ kind: 'verified', statement: 'ok' })).toEqual({
      kind: 'verified',
      text: 'ok',
    });
    expect(rSyntaxBadgeText({ kind: 'verified_in_ci', statement: 'ci' }).kind).toBe(
      'verified_in_ci'
    );
    expect(rSyntaxBadgeText({ kind: 'not_verified', statement: 'miss' }).kind).toBe('not_verified');
  });
  it('does not call a pending stamp verified, and names a failed check', () => {
    const pending = rSyntaxBadgeText({
      kind: 'pending',
      statement: 'R syntax is being checked.',
    });
    expect(pending.text).toMatch(/being checked/i);
    expect(pending.text).not.toMatch(/verified against r/i);
    expect(rSyntaxBadgeText({ kind: 'unknown', reason: 'verify_failed' }).text).toBe(
      'R check unavailable'
    );
    expect(rSyntaxBadgeText({ kind: 'unknown', reason: 'timeout' }).text).toBe(
      'R check unavailable'
    );
  });
});

describe('stored chi-square title', () => {
  it('keeps a finding title when the stored catalog title is only the test name', () => {
    const run = normalizeStoredAnalysisRun({
      id: 'run-chi',
      dataset_id: '11111111-1111-4111-8111-111111111111',
      op: 'chi_square',
      created_at: '2026-01-01T00:00:00.000Z',
      status: 'complete',
      result: { title: 'Chi-square' },
      report: { meta: { title: 'Chi-square' }, answer: 'Shift is about the same across Site.' },
    });
    const [attached] = attachStoredRuns(
      [
        {
          procedure: 'chi_square',
          run_id: 'run-chi',
          summary: {
            title: 'Shift is about the same across Site p = 0.811',
            line: 'Shift is about the same across Site.',
          },
        },
      ],
      [run!]
    ) as Array<{ summary?: { title?: string } }>;
    expect(attached.summary?.title).toBe('Shift is about the same across Site p = 0.811');
  });
});

describe('rCheckPhase', () => {
  it('keeps checking, then says still checking, and only then unavailable', () => {
    expect(rCheckPhase(0)).toBe('checking');
    expect(rCheckPhase(R_CHECK_STILL_AFTER - 1)).toBe('checking');
    expect(rCheckPhase(R_CHECK_STILL_AFTER)).toBe('still');
    expect(rCheckPhase(R_CHECK_POLL_LIMIT - 1)).toBe('still');
    expect(rCheckPhase(R_CHECK_POLL_LIMIT)).toBe('unavailable');
    expect(R_CHECK_POLL_LIMIT).toBeGreaterThan(R_CHECK_STILL_AFTER);
  });
});
