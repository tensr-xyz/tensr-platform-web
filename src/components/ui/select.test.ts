import { choiceSearchWords } from './select';

describe('choice list search wording (TEN-196)', () => {
  it.each([
    ['project', 'Search projects…', 'No matching project'],
    ['file', 'Search files…', 'No matching file'],
    ['dataset', 'Search datasets…', 'No matching dataset'],
    ['  weight  ', 'Search weights…', 'No matching weight'],
  ])('names %p in the search box and the empty line', (noun, search, none) => {
    expect(choiceSearchWords(noun)).toEqual({ search, none });
  });

  it.each([undefined, '', '   '])('falls back to questions for %p', noun => {
    expect(choiceSearchWords(noun)).toEqual({
      search: 'Search questions…',
      none: 'No matching question',
    });
  });
});
