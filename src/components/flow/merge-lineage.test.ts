import type { SourceFile } from '@/components/flow/sources-screen';
import { isWorkingVersion, mergeKind, mergeLineage } from './merge-lineage';

const upload = (name: string, rows: number): SourceFile => ({
  dataset_id: name,
  original_filename: name,
  n_rows: rows,
});

describe('isWorkingVersion', () => {
  it.each<[string, SourceFile, boolean]>([
    ['names a parent', { parent_dataset_id: 'p' }, true],
    ['a plain upload', { original_filename: 'a.sav' }, false],
    [
      'stack of two files, no parent',
      { producing_operation: 'fuse_waves', source_filenames: ['a.sav', 'b.sav'] },
      true,
    ],
    [
      'join by label, no parent',
      { lineage_label: 'Joined from a, b', source_filenames: ['a.csv', 'b.csv', 'c.csv'] },
      true,
    ],
    [
      'merge op with one name and no parent',
      { producing_operation: 'merge_datasets', source_filenames: ['a.sav'] },
      false,
    ],
    [
      'a recode with several names is not a merge',
      { producing_operation: 'recode', source_filenames: ['a.sav', 'b.sav'] },
      false,
    ],
    [
      'merge op that knows its origin',
      { producing_operation: 'merge_datasets', origin_dataset_id: 'o' },
      true,
    ],
  ])('%s', (_name, file, expected) => {
    expect(isWorkingVersion(file)).toBe(expected);
  });
});

describe('mergeKind', () => {
  it.each<[SourceFile, string | null]>([
    [{ producing_operation: 'fuse_waves' }, 'stack'],
    [{ producing_operation: 'merge_datasets' }, 'join'],
    [{ lineage_label: 'Wave stack · a + b' }, 'stack'],
    [{ lineage_label: 'Joined on ID' }, 'join'],
    [{ producing_operation: 'weight:rake' }, null],
  ])('%#', (file, expected) => {
    expect(mergeKind(file)).toBe(expected);
  });
});

describe('mergeLineage', () => {
  it.each([[[200, 200]], [[3000, 2400]], [[10, 20, 30, 40]]])(
    'lists the originals and adds the rows of a stack (%j)',
    sizes => {
      const uploads = sizes.map((rows, index) => upload(`part_${index}.sav`, rows));
      const total = sizes.reduce((all, rows) => all + rows, 0);
      const stacked: SourceFile = {
        producing_operation: 'fuse_waves',
        n_rows: total,
        source_filenames: uploads.map(file => file.original_filename || ''),
      };
      const lineage = mergeLineage(stacked, uploads);
      expect(lineage?.kind).toBe('stack');
      expect(lineage?.how).toBe(`Stacked from ${sizes.length} files`);
      expect(lineage?.parts.map(part => part.rows)).toEqual(sizes);
      const fmt = (value: number) => value.toLocaleString('en-US');
      expect(lineage?.sumText).toBe(`${sizes.map(fmt).join(' + ')} = ${fmt(total)} rows`);
    }
  );

  it('shows no sum when the parts do not add up, a part is unknown, or it is a join', () => {
    const uploads = [upload('a.sav', 100), upload('b.sav', 50)];
    const names = ['a.sav', 'b.sav'];
    expect(
      mergeLineage(
        { producing_operation: 'fuse_waves', n_rows: 140, source_filenames: names },
        uploads
      )?.sumText
    ).toBeNull();
    expect(
      mergeLineage(
        { producing_operation: 'fuse_waves', n_rows: 150, source_filenames: ['a.sav', 'zzz.sav'] },
        uploads
      )?.sumText
    ).toBeNull();
    const joined = mergeLineage(
      { producing_operation: 'merge_datasets', n_rows: 150, source_filenames: names },
      uploads
    );
    expect(joined?.how).toBe('Joined from 2 files');
    expect(joined?.sumText).toBeNull();
    expect(joined?.parts.map(part => part.rows)).toEqual([100, 50]);
  });

  it('matches names without case or extension and never reuses one upload twice', () => {
    const uploads = [upload('Wave1.SAV', 7), upload('wave1.csv', 9)];
    const lineage = mergeLineage(
      { producing_operation: 'fuse_waves', n_rows: 16, source_filenames: ['wave1', 'WAVE1.csv'] },
      uploads
    );
    expect(lineage?.parts.map(part => part.rows)).toEqual([7, 9]);
  });

  it('is null for a single-file version or an unmerged file', () => {
    expect(mergeLineage({ parent_dataset_id: 'p', source_filenames: ['a.sav'] }, [])).toBeNull();
    expect(
      mergeLineage({ producing_operation: 'recode', source_filenames: ['a', 'b'] }, [])
    ).toBeNull();
  });
});
