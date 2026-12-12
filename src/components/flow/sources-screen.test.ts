import { structureFileCanAttachAnswers } from '@/lib/attach-answers';
import {
  contextMark,
  fileMark,
  filesInProject,
  refreshTarget,
  resolveStackedSource,
  sourceFileMark,
  sourceFileNote,
  sourceRowCount,
  orderedVersionGroup,
  sourceFileName,
  setupBuiltNote,
  sourceVersionTitle,
  uniqueSourceUploads,
  weightVersionSummaryNote,
  workingVersionSections,
} from './sources-screen';

describe('sources screen', () => {
  it('labels a raw upload and a stacked file from the record', () => {
    expect(sourceFileNote({ original_filename: 'wave.sav' })).toBe('Raw upload');
    expect(
      sourceFileNote({
        parent_dataset_id: 'parent',
        lineage_label: 'Stacked wave.sav + extra.csv',
      })
    ).toBe('Stacked wave.sav + extra.csv');
    expect(sourceFileNote({ parent_dataset_id: 'parent' })).toBe('New version');
    expect(
      sourceFileNote({
        producing_operation: 'qualtrics_pull',
        lineage_label: 'Qualtrics · Wave 1 brand check',
      })
    ).toBe('Qualtrics · Wave 1 brand check');
    expect(sourceRowCount({ n_rows: 2406 })).toBe('2,406 rows');
    expect(sourceRowCount({})).toBe('No rows');
  });

  it.each([
    [
      { efficiency: 0.919, effective_base: 736.2, min: 0.64, max: 1.55 },
      'efficiency 91.9% · effective base 736 · 0.64–1.55',
    ],
    [
      { efficiency: 0.5, effective_base: 100, min: 0.1, max: 3 },
      'efficiency 50.0% · effective base 100 · 0.10–3.00',
    ],
    [
      { efficiency: 1, effective_base: 800, min: 1, max: 1 },
      'efficiency 100.0% · effective base 800 · 1.00–1.00',
    ],
  ] as const)('shows the weight summary on a Sources version: %j', (summary, note) => {
    expect(weightVersionSummaryNote({ weight_summary: summary })).toBe(note);
    expect(weightVersionSummaryNote({})).toBe('');
    expect(weightVersionSummaryNote({ weight_summary: null })).toBe('');
  });

  it('adds the day and time to a version label that does not already have them', () => {
    const labels = [
      'joined',
      'scaled',
      'filtered',
      'stacked',
      'computed',
      'calibrated',
      'merged',
      'coded themes',
      'standardised',
      'derived',
      'raked to region',
      'raked to age, region',
    ];
    for (const label of labels) {
      const titled = sourceVersionTitle({
        parent_dataset_id: 'parent-file',
        lineage_label: label,
        created_at: '2026-11-05T15:42:07Z',
      });
      const headed = label.charAt(0).toUpperCase() + label.slice(1);
      expect(titled.startsWith(`${headed} · `)).toBe(true);
      expect(titled).toMatch(/\d{1,2} \w{3} \d{2}:\d{2}:\d{2}$/);
      expect(titled).not.toBe(label);
    }
    expect(
      sourceVersionTitle({
        parent_dataset_id: 'parent-file',
        lineage_label: 'raked to region · 5 Nov 15:42:07',
        created_at: '2026-11-05T15:42:07Z',
      })
    ).toBe('Raked to region · 5 Nov 15:42:07');
    expect(sourceVersionTitle({ original_filename: 'panel.sav' })).toBe('panel.sav');
    expect(
      sourceVersionTitle({
        parent_dataset_id: 'parent-file',
        original_filename: 'cars_EN + DE + FR',
        lineage_label: 'fused',
        created_at: '2026-11-05T15:42:07Z',
      })
    ).toMatch(/^cars_EN \+ DE \+ FR · /);
  });

  it('names versions by the operation, not a generic file-style weighted stamp', () => {
    expect(
      sourceVersionTitle({
        parent_dataset_id: 'parent-file',
        original_filename: 'coffee_tracker_demo - weighted 16 Nov 00:42',
        lineage_label: 'raked to region · 16 Nov 00:42:01',
        created_at: '2026-11-16T00:42:01Z',
      })
    ).toBe('Raked to region · 16 Nov 00:42:01');
    expect(
      sourceVersionTitle({
        parent_dataset_id: 'parent-file',
        original_filename: 'coffee_tracker_demo.sav',
        lineage_label: 'coded themes · 16 Nov 00:42:15',
        created_at: '2026-11-16T00:42:15Z',
      })
    ).toBe('Coded themes · 16 Nov 00:42:15');
  });

  it('lists every version of one upload with the newest first', () => {
    const ordered = orderedVersionGroup([
      { dataset_id: 'early', updated_at: '2026-01-02T00:00:00Z' },
      { dataset_id: 'late', updated_at: '2026-03-02T00:00:00Z' },
      { dataset_id: 'mid', created_at: '2026-02-02T00:00:00Z' },
    ]);
    expect(ordered.map(file => file.dataset_id)).toEqual(['late', 'mid', 'early']);
  });

  it('puts every older version under one shared fold', () => {
    const sections = workingVersionSections([
      {
        dataset_id: 'a-new',
        origin_dataset_id: 'upload-a',
        parent_dataset_id: 'upload-a',
        updated_at: '2026-03-01T00:00:00Z',
      },
      {
        dataset_id: 'a-old',
        origin_dataset_id: 'upload-a',
        parent_dataset_id: 'upload-a',
        updated_at: '2026-01-01T00:00:00Z',
      },
      {
        dataset_id: 'b-new',
        origin_dataset_id: 'upload-b',
        parent_dataset_id: 'upload-b',
        updated_at: '2026-04-01T00:00:00Z',
      },
      {
        dataset_id: 'b-old',
        origin_dataset_id: 'upload-b',
        parent_dataset_id: 'upload-b',
        updated_at: '2026-02-01T00:00:00Z',
      },
    ]);
    expect(sections.tips.map(file => file.dataset_id)).toEqual(['b-new', 'a-new']);
    expect(sections.older.map(file => file.dataset_id)).toEqual(['b-old', 'a-old']);
    expect(sections.tipIdFor(sections.older[0])).toBe('b-new');
    expect(sections.tipIdFor(sections.older[1])).toBe('a-new');
  });

  it('keeps a raked working version on Sources when project_id was blank', () => {
    const listed = filesInProject(
      [
        {
          dataset_id: 'upload',
          project_id: 'coffee',
          original_filename: 'coffee_tracker_demo.csv',
        },
        {
          dataset_id: 'raked',
          project_id: '',
          parent_dataset_id: 'upload',
          original_filename: 'coffee_tracker_demo - 6 Nov 00:20',
        },
        {
          dataset_id: 'other',
          project_id: 'elsewhere',
          parent_dataset_id: 'upload',
        },
      ],
      'coffee'
    );
    expect(listed.map(file => file.dataset_id)).toEqual(['upload', 'raked']);
  });

  it('lists each upload once after a refresh duplicates the same file', () => {
    const once = uniqueSourceUploads([
      {
        dataset_id: 'a',
        original_filename: 'audience_check.sav',
        n_rows: 400,
        n_cols: 40,
      },
      {
        dataset_id: 'a',
        original_filename: 'audience_check.sav',
        n_rows: 400,
        n_cols: 40,
      },
    ]);
    expect(once.map(file => file.dataset_id)).toEqual(['a']);

    const sameShape = uniqueSourceUploads([
      {
        dataset_id: 'root-1',
        original_filename: 'wave.sav',
        n_rows: 200,
        n_cols: 12,
      },
      {
        dataset_id: 'root-2',
        original_filename: 'Wave.sav',
        n_rows: 200,
        n_cols: 12,
      },
      {
        dataset_id: 'other',
        original_filename: 'wave_b.sav',
        n_rows: 200,
        n_cols: 12,
      },
    ]);
    expect(sameShape.map(file => file.dataset_id)).toEqual(['root-1', 'other']);

    const differentSize = uniqueSourceUploads([
      {
        dataset_id: 'v1',
        original_filename: 'panel.sav',
        n_rows: 100,
        n_cols: 8,
      },
      {
        dataset_id: 'v2',
        original_filename: 'panel.sav',
        n_rows: 150,
        n_cols: 8,
      },
    ]);
    expect(differentSize.map(file => file.dataset_id)).toEqual(['v1', 'v2']);
  });

  it('opens a stacked source when the file is in the library, else says why not', () => {
    const library = [
      {
        dataset_id: 'de',
        original_filename: 'cars_DE.sav',
        project_id: 'other',
      },
    ];
    expect(resolveStackedSource('cars_DE.sav', library).file?.dataset_id).toBe('de');
    expect(resolveStackedSource('cars_FR.sav', library)).toEqual({
      file: null,
      note: 'Used in a stacked file · not on this project',
    });
  });

  it('marks context documents by kind', () => {
    expect(contextMark('questionnaire')).toBe('PDF');
    expect(contextMark('brief')).toBe('DOC');
    expect(contextMark('report')).toBe('PPT');
    expect(fileMark('wave.sav')).toBe('SAV');
    expect(fileMark('wave.zsav')).toBe('SAV');
    expect(fileMark('extra.csv')).toBe('CSV');
    expect(fileMark('panel.tsv')).toBe('TSV');
    for (const name of ['export.tab', 'Export.TXT', 'legacy.dat'])
      expect(fileMark(name)).toBe('TXT');
  });

  it('keeps the parent SAV mark on a raked working version', () => {
    const parent = {
      id: 'parent',
      dataset_id: 'parent',
      original_filename: 'coffee_tracker_demo.sav',
    };
    const raked = {
      id: 'raked',
      dataset_id: 'raked',
      parent_dataset_id: 'parent',
      original_filename: 'fa975e35-6c23-4a11-8abc-1234567890ab.sav',
      lineage_label: 'Raked to region, gender · 23 Nov 12:52:42',
    };
    expect(sourceFileMark(raked, [parent, raked])).toBe('SAV');
    expect(sourceFileMark(parent, [parent, raked])).toBe('SAV');
  });

  it('marks a Triple-S zip as SSS from member names, not FILE', () => {
    expect(
      sourceFileMark({
        id: 'zip-1',
        dataset_id: 'zip-1',
        original_filename: 'brands_triples.zip',
        source_filenames: ['brands.sss', 'brands.asc'],
      })
    ).toBe('SSS');
    expect(
      sourceFileMark({
        id: 'zip-2',
        dataset_id: 'zip-2',
        original_filename: 'wave.zip',
        source_filenames: ['wave.mdd', 'wave.ddf'],
      })
    ).toBe('MDD');
    expect(
      sourceFileMark({
        id: 'zip-3',
        dataset_id: 'zip-3',
        original_filename: 'plain.zip',
      })
    ).toBe('FILE');
  });

  it('shows the file name and never the id', () => {
    expect(
      sourceFileName({
        id: 'fa975e35-6c23-4a11-8abc-1234567890ab',
        original_filename: 'fa975e35-6c23-4a11-8abc-1234567890ab.sav',
        source_filenames: ['coffee_tracker_demo.sav'],
      })
    ).toBe('coffee_tracker_demo.sav');
    expect(
      sourceFileName({
        id: 'fa975e35-6c23-4a11-8abc-1234567890ab',
        lineage_label: 'Coded',
      })
    ).toBe('Coded');
  });

  it('names the platform on a pulled file from any live connector', () => {
    for (const [op, name] of [
      ['qualtrics_pull', 'Qualtrics'],
      ['surveymonkey_pull', 'SurveyMonkey'],
      ['forsta_pull', 'Forsta / Decipher'],
      ['alchemer_pull', 'Alchemer'],
      ['unicom_pull', 'UNICOM Intelligence'],
    ] as const) {
      expect(sourceFileNote({ producing_operation: op })).toBe(name);
      expect(
        sourceFileNote({
          producing_operation: op,
          survey_connector: { platform: op.replace('_pull', ''), survey_name: 'Tracker' },
        })
      ).toBe(`${name} · Tracker`);
    }
    expect(sourceFileNote({ producing_operation: 'unknown_pull' })).toBe('Raw upload');
  });

  it('refreshes the newest version of an upload, not the first one', () => {
    const root = { dataset_id: 'root', updated_at: '2026-11-01T10:00:00Z' };
    const later = {
      dataset_id: 'v2',
      origin_dataset_id: 'root',
      parent_dataset_id: 'root',
      updated_at: '2026-11-03T10:00:00Z',
    };
    const newest = {
      dataset_id: 'v3',
      origin_dataset_id: 'root',
      parent_dataset_id: 'v2',
      updated_at: '2026-11-05T10:00:00Z',
    };
    const other = {
      dataset_id: 'x',
      origin_dataset_id: 'other',
      updated_at: '2026-12-01T10:00:00Z',
    };
    expect(refreshTarget([root, later, newest, other], root).dataset_id).toBe('v3');
    expect(refreshTarget([root, other], root).dataset_id).toBe('root');
    expect(refreshTarget([], root).dataset_id).toBe('root');
  });

  it.each([
    [{ n_built: 1 }, 'Built 1 table from your setup file. Open Tables to see it.'],
    [
      { n_built: 3, n_repeats: 1 },
      'Built 3 tables from your setup file. Open Tables to see them. 1 table repeated another and was built once.',
    ],
    [{ n_built: 0, labels_applied: 1 }, 'Carried 1 label across.'],
    [
      { n_built: 2, labels_applied: 12, n_repeats: 2 },
      'Built 2 tables from your setup file. Open Tables to see them. Carried 12 labels across. 2 tables repeated others and were built once.',
    ],
    [{ n_built: 0 }, 'Nothing was built from your setup file.'],
  ])('says what a setup file brought in', (result, note) => {
    expect(setupBuiltNote(result)).toBe(note);
  });

  it('offers Attach the answers on the file menu for any Triple-S .sss', () => {
    expect(structureFileCanAttachAnswers('brands.sss')).toBe(true);
    expect(structureFileCanAttachAnswers('Wave Tracker.SSS')).toBe(true);
    expect(structureFileCanAttachAnswers('brands.sav')).toBe(false);
    expect(structureFileCanAttachAnswers('brands_triples.zip')).toBe(false);
  });
});
