import {
  isTranslatedBaseLabel,
  localiseBook,
  localiseGrid,
  localiseLabel,
  normalizeOutputLanguage,
} from './output-labels';
import {
  normalizeReportDocument,
  reportDocumentForApi,
  setDefaultLabels,
  setOutputLanguage,
  setTableOutputLanguage,
  tableOutputLanguage,
  presentTableObject,
  insertTable,
} from './report-document';

function book(rows: Array<[string, string]>, banners: Array<[string, string]>) {
  return {
    banner_columns: banners.map(([id, label]) => ({ id, label })),
    rows: rows.map(([label, kind], index) => ({
      id: `r${index}`,
      label,
      kind,
      cells: banners.map(([id]) => ({ banner_id: id, percent: 10 })),
    })),
  };
}

describe('localiseLabel', () => {
  it.each([
    ['Total', 'de', 'Gesamt'],
    ['Total', 'nl', 'Totaal'],
    ['NET', 'fr', 'NET'],
    ['Base', 'es', 'Base'],
    ['Weighted base', 'pt', 'Base ponderada'],
    ['Std dev', 'it', 'Deviazione standard'],
    ['Row %', 'de', 'Zeilen-%'],
    ['Brand A', 'de', 'Brand A'],
    ['NET Agree', 'de', 'NET Agree'],
  ])('%s in %s reads %s', (label, language, expected) => {
    expect(localiseLabel(label, { language })).toBe(expected);
  });

  it.each([
    [{ net: 'Combined', total: 'Everyone' }, 'en', 'Combined', 'Everyone', 'Combined Agree'],
    [{ net: 'Top box', total: 'All adults' }, 'de', 'Top box', 'All adults', 'Top box Agree'],
    [{ net: 'NET', total: 'Total' }, 'de', 'NET', 'Gesamt', 'NET Agree'],
  ])('a rename beats the language: %j in %s', (renames, language, net, total, agree) => {
    expect(localiseLabel('NET', { language, renames })).toBe(net);
    expect(localiseLabel('Total', { language, renames })).toBe(total);
    expect(localiseLabel('NET Agree', { language, renames })).toBe(agree);
  });

  it('normalises language names and codes', () => {
    expect(normalizeOutputLanguage('DE')).toBe('de');
    expect(normalizeOutputLanguage('fr-CA')).toBe('fr');
    expect(normalizeOutputLanguage('Español')).toBe('es');
    expect(normalizeOutputLanguage('klingon')).toBe('en');
    expect(normalizeOutputLanguage('', true)).toBe('');
  });

  it('knows a base row in every language', () => {
    for (const language of ['fr', 'de', 'es', 'it', 'pt', 'nl']) {
      expect(isTranslatedBaseLabel(localiseLabel('Unweighted base', { language }))).toBe(true);
    }
    expect(isTranslatedBaseLabel('Brand A')).toBe(false);
  });
});

describe('localiseBook and localiseGrid', () => {
  it('rewrites headings, rows and stubs and leaves the input alone', () => {
    const input = book(
      [
        ['Alpha', 'category'],
        ['NET', 'net'],
        ['Base', 'base'],
      ],
      [
        ['total', 'Total'],
        ['g1', 'Group one'],
      ]
    );
    const before = JSON.stringify(input);
    const out = localiseBook(input, { language: 'de', renames: { net: 'Summe' } });
    expect(JSON.stringify(input)).toBe(before);
    expect(out.banner_columns.map(col => col.label)).toEqual(['Gesamt', 'Group one']);
    expect(out.rows.map(row => row.label)).toEqual(['Alpha', 'Summe', 'Basis']);
  });

  it('returns the same book when nothing is renamed', () => {
    const input = book([['Alpha', 'category']], [['total', 'Total']]);
    expect(localiseBook(input)).toBe(input);
  });

  it('translates only the header row and first column of a run grid', () => {
    const rows = [
      ['', 'Total', 'Mean'],
      ['Total', '5', '7'],
      ['Mean', '1', '2'],
    ];
    expect(localiseGrid(rows, { language: 'fr' })).toEqual([
      ['', 'Total', 'Moyenne'],
      ['Total', '5', '7'],
      ['Moyenne', '1', '2'],
    ]);
  });
});

describe('report document language', () => {
  const makeDoc = (count: number) => {
    let doc = normalizeReportDocument({ pages: [{ id: 'p1', title: 'Page' }] });
    for (let i = 0; i < count; i += 1) doc = insertTable(doc, 'p1', { tableSpecId: `spec${i}` });
    return doc;
  };

  it.each([1, 3, 5])('a table override beats the report language with %i tables', count => {
    let doc = setOutputLanguage(makeDoc(count), 'de');
    const tables = doc.pages[0].objects.filter(obj => obj.kind === 'table');
    doc = setTableOutputLanguage(doc, 'p1', tables[0].id, 'fr');
    const [first, ...rest] = doc.pages[0].objects.filter(obj => obj.kind === 'table');
    expect(tableOutputLanguage(doc, first)).toBe('fr');
    for (const other of rest) expect(tableOutputLanguage(doc, other)).toBe('de');
    doc = setTableOutputLanguage(doc, 'p1', first.id, '');
    expect(tableOutputLanguage(doc, doc.pages[0].objects[0])).toBe('de');
  });

  it('shows the rename and language in the table grid and sends both to the API', () => {
    let doc = setDefaultLabels(makeDoc(2), { net: 'Combined', total: 'Everyone' });
    doc = setOutputLanguage(doc, 'nl');
    const [one, two] = doc.pages[0].objects;
    doc = setTableOutputLanguage(doc, 'p1', two.id, 'en');
    const source = book(
      [
        ['Alpha', 'category'],
        ['NET', 'net'],
        ['Base', 'base'],
      ],
      [['total', 'Total']]
    );
    const first = presentTableObject(doc, 'p1', one.id, source);
    const second = presentTableObject(doc, 'p1', two.id, source);
    expect(first.rows?.map(row => row.label)).toEqual(['Alpha', 'Combined', 'Basis']);
    expect((first.banner_columns as Array<{ label: string }>)[0].label).toBe('Everyone');
    expect(second.rows?.map(row => row.label)).toEqual(['Alpha', 'Combined', 'Base']);
    const wire = reportDocumentForApi(doc) as {
      output_language: string;
      pages: Array<{ objects: Array<{ output_language: string }> }>;
    };
    expect(wire.output_language).toBe('nl');
    expect(wire.pages[0].objects.map(obj => obj.output_language)).toEqual(['', 'en']);
    const back = normalizeReportDocument(wire);
    expect(back.outputLanguage).toBe('nl');
    expect(back.pages[0].objects[1].outputLanguage).toBe('en');
  });
});
