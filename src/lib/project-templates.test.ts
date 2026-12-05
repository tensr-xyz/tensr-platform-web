import {
  BLANK_START_OPTION,
  canRenameTemplate,
  canSaveTemplate,
  cleanTemplateName,
  defaultKeepKeys,
  keptLabels,
  partCountLabel,
  savedTemplateMessage,
  toggleKeepKey,
  type TemplatePart,
  copyListNote,
  copySetupDisclosureLabel,
  defaultTemplateName,
  flattenStartOptions,
  parseStartSelection,
  partitionStartOptions,
  startSelectionKey,
  thenNoteForSelection,
} from './project-templates';

describe('project start-from options (TEN-196)', () => {
  it('flattens blank, copy-setup projects and team templates', () => {
    const rows = flattenStartOptions({
      blank: BLANK_START_OPTION,
      projects: [
        {
          id: 'p1',
          kind: 'project',
          title: 'Brand tracker W4 (copy setup)',
          blurb:
            'Keeps weights, derived questions, banners, recipes and report layout. Leaves data behind.',
        },
      ],
      templates: [
        {
          id: 't1',
          kind: 'template',
          title: 'Team template · Ad-hoc U&A study',
          blurb: 'Saved by your team · 3 recipes · house report style',
        },
      ],
      then_note: 'Upload the new wave.',
    });
    expect(rows).toHaveLength(3);
    expect(rows[0].title).toBe('Blank project');
    expect(rows[1].title).toContain('copy setup');
    expect(rows[2].title).toContain('Team template');
  });

  it('round-trips the selected start key', () => {
    expect(startSelectionKey(BLANK_START_OPTION)).toBe('blank');
    expect(
      startSelectionKey({
        id: 'p1',
        kind: 'project',
        title: 'A',
        blurb: 'B',
      })
    ).toBe('project:p1');
    expect(parseStartSelection('blank')).toEqual({ source_kind: 'blank', source_id: null });
    expect(parseStartSelection('template:t9')).toEqual({
      source_kind: 'template',
      source_id: 't9',
    });
  });

  it('shows the then-note only when copying a setup', () => {
    expect(thenNoteForSelection('blank', 'Upload the new wave.')).toBeNull();
    expect(thenNoteForSelection('project:p1', 'Upload the new wave.')).toBe('Upload the new wave.');
  });

  it('names a saved template from the project label', () => {
    expect(defaultTemplateName('Brand tracker W4')).toBe('Brand tracker W4 template');
    expect(defaultTemplateName('')).toBe('Project template');
  });

  it('partitions blank, copy-setup projects and templates for the capped dialog', () => {
    const projects = Array.from({ length: 15 }, (_, i) => ({
      id: `p${i + 1}`,
      kind: 'project' as const,
      title: `Study ${i + 1} (copy setup)`,
      blurb: 'Keeps setup. Leaves data behind.',
    }));
    const rows = flattenStartOptions({
      blank: BLANK_START_OPTION,
      projects,
      templates: [
        {
          id: 't1',
          kind: 'template',
          title: 'Team template · Ad-hoc',
          blurb: 'Saved by your team',
        },
      ],
      then_note: 'Upload the new wave.',
    });
    const parts = partitionStartOptions(rows);
    expect(parts.blank.title).toBe('Blank project');
    expect(parts.projects).toHaveLength(15);
    expect(parts.templates).toHaveLength(1);
    expect(copySetupDisclosureLabel(15, false)).toBe('15 projects · ▾');
    expect(copySetupDisclosureLabel(1, true)).toBe('1 project · ▴');
  });
});

describe('save as template choices (TEN-196)', () => {
  const part = (key: string, label: string, count: number): TemplatePart => ({
    key,
    label,
    count,
    available: count > 0,
  });

  it.each([
    [
      [part('brief', 'Study brief', 1), part('audiences', 'Saved audiences', 4)],
      ['brief', 'audiences'],
    ],
    [[part('brief', 'Study brief', 0), part('recipes', 'Recipes', 2)], ['recipes']],
    [[part('brief', 'Study brief', 0)], []],
    [null, []],
  ])('ticks only what exists to begin with (%#)', (parts, expected) => {
    expect(defaultKeepKeys(parts as TemplatePart[] | null)).toEqual(expected);
  });

  it.each([
    [['a'], 'b', true, ['a', 'b']],
    [['a', 'b'], 'a', false, ['b']],
    [['a'], 'a', true, ['a']],
    [[], 'z', false, []],
  ])('toggles a part (%#)', (current, key, on, expected) => {
    expect(toggleKeepKey(current as string[], key as string, on as boolean)).toEqual(expected);
  });

  it.each([
    ['House study', ['brief'], false, true],
    ['   ', ['brief'], false, false],
    ['House study', [], false, false],
    ['House study', ['brief'], true, false],
  ])('only saves with a name and something to keep (%#)', (name, keep, busy, ok) => {
    expect(canSaveTemplate(name as string, keep as string[], busy as boolean)).toBe(ok);
  });

  it('tidies the name', () => {
    expect(cleanTemplateName('  Tracker   pack ')).toBe('Tracker pack');
    expect(cleanTemplateName(null)).toBe('');
  });

  it('labels counts without showing codes', () => {
    expect(partCountLabel(part('recipes', 'Recipes', 0))).toBe('Nothing here yet');
    expect(partCountLabel(part('brief', 'Study brief', 1))).toBe('');
    expect(partCountLabel(part('audiences', 'Saved audiences', 6))).toBe('6');
  });

  it.each([
    ['tables', 'Table definitions'],
    ['recipes', 'Recipes'],
    ['weights', 'Weights'],
  ])('says a part could not be read rather than that it is empty (%s)', (key, label) => {
    const unreadable = { ...part(key, label, 0), unreadable: true };
    expect(partCountLabel(unreadable)).toBe('Could not read');
    expect(defaultKeepKeys([unreadable, part('brief', 'Study brief', 1)])).toEqual(['brief']);
  });

  it.each([
    [['Study brief'], 'It keeps study brief.'],
    [['Study brief', 'Recipes'], 'It keeps study brief and recipes.'],
    [
      ['Study brief', 'Saved audiences', 'Recipes'],
      'It keeps study brief, saved audiences and recipes.',
    ],
  ])('confirms what was kept (%#)', (kept, phrase) => {
    const text = savedTemplateMessage('House study', kept as string[]);
    expect(text).toContain('Saved “House study” as a team template.');
    expect(text).toContain(phrase);
  });

  it('lists kept labels in dialog order', () => {
    const parts = [
      part('brief', 'Study brief', 1),
      part('recipes', 'Recipes', 2),
      part('audiences', 'Saved audiences', 3),
    ];
    expect(keptLabels(parts, ['audiences', 'brief'])).toEqual(['Study brief', 'Saved audiences']);
  });
});

describe('renaming a team template (TEN-196)', () => {
  it.each([
    ['Ad-hoc U&A', 'Ad-hoc U&A study', true],
    ['Ad-hoc U&A', '  Ad-hoc   U&A  ', false],
    ['Tracker', '   ', false],
    ['', 'First name', true],
    [null, 'Named', true],
    ['House style', 'House style', false],
  ])('%s -> %s is %s', (current, next, expected) => {
    expect(canRenameTemplate(current, next)).toBe(expected);
  });
});

describe('save confirmation wording and copy-list note (TEN-196)', () => {
  it.each([
    [['Study brief', 'Banners', 'AI settings'], 'It keeps study brief, banners and AI settings.'],
    [['AI settings'], 'It keeps AI settings.'],
    [
      ['Table definitions', 'Weights (targets only, never the weight values)'],
      'It keeps table definitions and weights (targets only, never the weight values).',
    ],
    [
      ['Report layout and decks', 'AI settings'],
      'It keeps report layout and decks and AI settings.',
    ],
  ])('never lower-cases an acronym: %j', (kept, expected) => {
    const message = savedTemplateMessage('House', kept);
    expect(message).toContain(expected);
    expect(message).not.toContain('aI ');
  });

  it.each([
    ['  Lists every active project you can open.  ', 'Lists every active project you can open.'],
    [undefined, ''],
    [null, ''],
    ['', ''],
  ])('copyListNote(%j)', (note, expected) => {
    expect(copyListNote(note)).toBe(expected);
  });
});
