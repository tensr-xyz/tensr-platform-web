import JSZip from 'jszip';
import {
  canUploadAlone,
  matchStructureAnswers,
  resolveUploadSelection,
  fileStem,
} from '@/lib/pair-structure-upload';

function fakeFile(name: string, body = 'x'): File {
  return new File([body], name, { type: 'application/octet-stream' });
}

describe('pair-structure-upload (TEN-158 C1 multi-file pick)', () => {
  it('matches structure and answers by stem across three shapes', () => {
    const cases: [File[], string, string][] = [
      [[fakeFile('wave.sss'), fakeFile('wave.asc')], 'wave.sss', 'wave.asc'],
      [[fakeFile('spend.mdd'), fakeFile('spend.ddf')], 'spend.mdd', 'spend.ddf'],
      [
        [fakeFile('notes.SSS'), fakeFile('other.csv'), fakeFile('notes.dat')],
        'notes.SSS',
        'notes.dat',
      ],
    ];
    for (const [files, structureName, answersName] of cases) {
      const matched = matchStructureAnswers(files);
      expect(matched?.structure.name).toBe(structureName);
      expect(matched?.answers.name).toBe(answersName);
    }
  });

  it('zips a multi-file pick so upload hits the zip pairing path', async () => {
    const result = await resolveUploadSelection([
      fakeFile('brands.sss', '<sss/>'),
      fakeFile('brands.asc', '11\n'),
    ]);
    expect(result.kind).toBe('paired');
    if (result.kind !== 'paired') return;
    expect(result.file.name).toBe('brands.zip');
    expect(result.file.type).toBe('application/zip');
    const bytes = await new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.onerror = () => reject(reader.error);
      reader.readAsArrayBuffer(result.file);
    });
    const zip = await JSZip.loadAsync(bytes);
    expect(Object.keys(zip.files).sort()).toEqual(['brands.asc', 'brands.sss']);
  });

  it('leaves a single file alone and refuses a lone answers file as a dataset', async () => {
    const single = await resolveUploadSelection([fakeFile('only.sav')]);
    expect(single).toEqual({ kind: 'single', file: expect.objectContaining({ name: 'only.sav' }) });
    expect(canUploadAlone(fakeFile('only.asc'))).toBe(false);
    expect(canUploadAlone(fakeFile('study.sss'))).toBe(true);
    expect(fileStem('path/Wave.SSS')).toBe('wave');
  });

  it('does not key off a specific fixture name — any stem pairs', async () => {
    const result = await resolveUploadSelection([
      fakeFile('tracker_wave_3.sss', 'xml'),
      fakeFile('tracker_wave_3.asc', 'rows'),
    ]);
    expect(result.kind).toBe('paired');
    if (result.kind !== 'paired') return;
    expect(result.structureName).toBe('tracker_wave_3.sss');
    expect(result.answersName).toBe('tracker_wave_3.asc');
  });
});
