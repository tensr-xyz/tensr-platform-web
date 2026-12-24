import { defaultJoinPicks, joinPartnerId } from './join-files';
import { defaultStackPicks, otherProjectFiles, type StackFile } from './stack-waves';

const file = (id: string, project: string): StackFile =>
  ({ dataset_id: id, original_filename: `${id}.sav`, project_id: project }) as StackFile;

const cols = (...names: string[]) => names.map(name => ({ name }));

describe('otherProjectFiles', () => {
  const files = [file('a', 'p1'), file('b', 'p2'), file('c', 'p3')];
  const base = {
    files,
    picked: [] as string[],
    references: [] as ReturnType<typeof cols>[],
    columnsById: {} as Record<string, ReturnType<typeof cols>>,
    projectNames: { p1: 'One', p2: 'Two', p3: 'Three' },
    projectInfo: {} as Record<string, { name: string; active: boolean }>,
    lookupsDone: true,
  };

  it('lists every file when columns are not known yet or this project has no uploads', () => {
    expect(otherProjectFiles(base).map(f => f.dataset_id)).toEqual(['a', 'b', 'c']);
    expect(
      otherProjectFiles({ ...base, references: [cols('q1', 'q2')] }).map(f => f.dataset_id)
    ).toEqual(['a', 'b', 'c']);
  });

  it('hides only a file whose columns are known and barely overlap', () => {
    const shown = otherProjectFiles({
      ...base,
      references: [cols('q1', 'q2', 'q3', 'q4')],
      columnsById: { a: cols('q1', 'q2', 'q3'), b: cols('x', 'y', 'z') },
    });
    expect(shown.map(f => f.dataset_id)).toEqual(['a', 'c']);
  });

  it('keeps a picked file listed even when it does not overlap', () => {
    const shown = otherProjectFiles({
      ...base,
      picked: ['b'],
      references: [cols('q1', 'q2')],
      columnsById: { b: cols('x', 'y') },
    });
    expect(shown.map(f => f.dataset_id)).toContain('b');
  });

  it('hides files from archived projects but keeps files while lookups are pending', () => {
    const archived = {
      ...base,
      projectNames: {},
      projectInfo: { p1: { name: 'One', active: true }, p2: { name: 'Two', active: false } },
    };
    expect(otherProjectFiles(archived).map(f => f.dataset_id)).toEqual(['a', 'c']);
    expect(otherProjectFiles({ ...archived, lookupsDone: false }).map(f => f.dataset_id)).toEqual([
      'a',
      'b',
      'c',
    ]);
  });

  it('gives the same list on a reopen with the same inputs', () => {
    const inputs = { ...base, references: [cols('q1')], columnsById: { a: cols('q1') } };
    expect(otherProjectFiles(inputs)).toEqual(otherProjectFiles({ ...inputs }));
  });
});

describe('defaultJoinPicks', () => {
  it('picks two different files once the list has loaded', () => {
    expect(defaultJoinPicks(['a', 'b', 'c'], '', '')).toEqual({ left: 'a', right: 'b' });
    expect(defaultJoinPicks(['a', 'b'], '', '', 'b')).toEqual({ left: 'b', right: 'a' });
  });

  it('repairs a right side that equals the left or is no longer listed', () => {
    expect(defaultJoinPicks(['a', 'b', 'c'], 'b', 'b')).toEqual({ left: 'b', right: 'a' });
    expect(defaultJoinPicks(['a', 'b', 'c'], 'a', 'gone')).toEqual({ left: 'a', right: 'b' });
  });

  it('keeps valid picks and handles one file or none', () => {
    expect(defaultJoinPicks(['a', 'b', 'c'], 'c', 'a')).toEqual({ left: 'c', right: 'a' });
    expect(defaultJoinPicks(['a'], '', '')).toEqual({ left: 'a', right: '' });
    expect(defaultJoinPicks([], '', '')).toEqual({ left: '', right: '' });
  });
});

describe('joinPartnerId', () => {
  it('skips the next listed file when it shares no ID column', () => {
    expect(
      joinPartnerId('coffee', ['coffee', 'comments', 'weights'], {
        coffee: [
          { name: 'id', label: 'Respondent ID' },
          { name: 'sat', label: 'Satisfaction' },
        ],
        comments: [
          { name: 'note', label: 'Comment' },
          { name: 'theme', label: 'Theme' },
        ],
        weights: [
          { name: 'id', label: 'Respondent ID' },
          { name: 'weight', label: 'Panel weight' },
        ],
      })
    ).toBe('weights');
  });
});

describe('defaultStackPicks', () => {
  it('opens on the file in use and leaves unrelated uploads unticked', () => {
    const coffee = Array.from({ length: 15 }, (_, index) => ({ name: `q${index}` }));
    expect(
      defaultStackPicks(['coffee', 'comments', 'cars'], 'coffee', {
        coffee,
        comments: [{ name: 'note' }],
        cars: [{ name: 'brand' }],
      })
    ).toEqual(['coffee']);
  });

  it('also ticks another upload that shares most of those columns', () => {
    const wave = [{ name: 'id' }, { name: 'sat' }, { name: 'region' }];
    expect(
      defaultStackPicks(['w1', 'w2', 'comments'], 'w1', {
        w1: wave,
        w2: wave,
        comments: [{ name: 'note' }],
      })
    ).toEqual(['w1', 'w2']);
  });
});
