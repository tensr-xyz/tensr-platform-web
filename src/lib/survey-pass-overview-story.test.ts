import { keyFindingsStoryFromDocument } from './survey-pass-overview-story';

describe('keyFindingsStoryFromDocument', () => {
  test.each([
    {
      name: 'story then numbered list',
      body: 'Satisfaction is high in the North.\n\n1. Satisfaction by Region\n2. Spend by Age',
      want: 'Satisfaction is high in the North.',
    },
    {
      name: 'multi-sentence story',
      body: 'Overall favourability holds. Spend differs by region.\n\n1. Favourability by Region',
      want: 'Overall favourability holds. Spend differs by region.',
    },
    {
      name: 'list only — no story',
      body: '1. Satisfaction by Region\n2. Spend by Age',
      want: '',
    },
  ])('$name', ({ body, want }) => {
    expect(
      keyFindingsStoryFromDocument({
        pages: [{ title: 'Key findings', objects: [{ kind: 'text', text: body }] }],
      })
    ).toBe(want);
  });

  test('ignores other pages and empty documents', () => {
    expect(keyFindingsStoryFromDocument(null)).toBe('');
    expect(keyFindingsStoryFromDocument({ pages: [] })).toBe('');
    expect(
      keyFindingsStoryFromDocument({
        pages: [{ title: 'Themes · Why?', objects: [{ kind: 'text', text: 'Themes only.' }] }],
      })
    ).toBe('');
  });
});
