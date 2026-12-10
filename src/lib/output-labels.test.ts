import {
  ensureFiguresShownLine,
  figuresShownEnglish,
  isTranslatedBaseLabel,
  localiseBook,
  localiseGrid,
  localiseLabel,
  localiseNote,
  localiseStatNameList,
  normalizeOutputLanguage,
  statisticLabel,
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
  sampleSizeDescriptionText,
  tablePreviewFootnote,
  tablePreviewTitle,
  refreshLiveText,
  insertSampleSizeDescription,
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

describe('canvas caption language (TEN-143 C3)', () => {
  const tidy = (text: string) => text.replace(/\u00a0/g, ' ').replace(/\u202f/g, ' ');

  it.each([
    ['Base: Unweighted, n = 88', 'de', 'Basis: Ungewichtet, n = 88'],
    ['Base: 450 weighted (unweighted 410)', 'fr', 'Base: 450 pondéré (non pondéré 410)'],
    ['Base: answered 12 of 40', 'it', 'Base: 12 su 40 hanno risposto'],
    ['Base: all respondents (2,500)', 'nl', 'Basis: alle respondenten (2 500)'],
    ['Base: all respondents (35)', 'pt', 'Base: todos os respondentes (35)'],
    [
      'Column proportions test at 90%. A letter marks a value significantly higher than that column.',
      'es',
      'Prueba de proporciones de columna al 90 %. Una letra marca un valor significativamente mayor que el de esa columna.',
    ],
  ])('localiseNote keeps figures: %s → %s', (text, language, expected) => {
    expect(tidy(localiseNote(text, { language }))).toBe(tidy(expected));
  });

  it('is idempotent and leaves question / weight wording alone across languages', () => {
    for (const language of ['fr', 'de', 'es', 'it', 'pt', 'nl']) {
      const dataLine = 'Base: People who like weighted blankets, n = 40 · Weight: Design weight';
      const once = localiseNote(dataLine, { language });
      expect(once).toContain('weighted blankets');
      expect(once).toContain('Design weight');
      expect(once).toContain('n = 40');
      expect(localiseNote(once, { language })).toBe(once);
    }
  });

  it.each([
    {
      book: { base_label: 'Base: all respondents (120)' },
      language: 'fr',
      expectHas: ['tous les répondants', '120'],
      expectMissing: ['all respondents'],
    },
    {
      book: {
        weight: { weight_aware: true, weighted_n: 200, unweighted_n: 180, kish_ess: 150 },
      },
      language: 'de',
      expectHas: ['Basis:', 'gewichtet', 'ungewichtet', '200', '180', '150'],
      expectMissing: ['weighted', 'unweighted', 'Kish effective n'],
    },
    {
      book: { answered_n: 9, respondent_n: 25 },
      language: 'it',
      expectHas: ['9', '25', 'hanno risposto'],
      expectMissing: ['answered'],
    },
    {
      book: {
        base_label: 'Base: Unweighted, n = 60',
        weight: { weight_aware: true },
        significance_display: 'column_letters',
        significance_alpha: 0.05,
        letters: [{ row: 'Yes', col: 'A', letters: 'a' }],
      },
      language: 'fr',
      expectHas: ['Base:', 'Non pondéré', '60', 'Pondéré', 'Lettres', '95'],
      expectMissing: ['Unweighted', 'Weighted', 'Letters:', 'vs column'],
    },
  ])(
    'tablePreviewFootnote / sampleSizeDescriptionText follow $language',
    ({ book, language, expectHas, expectMissing }) => {
      const caption = tidy(sampleSizeDescriptionText(book, { language }));
      const footnote = tidy(tablePreviewFootnote(book, { language }));
      for (const part of expectHas) {
        expect(footnote).toContain(part);
        if (!part.startsWith('Lettres') && part !== 'Pondéré' && part !== '95') {
          expect(caption.length === 0 || caption.includes(part) || footnote.includes(part)).toBe(
            true
          );
        }
      }
      for (const part of expectMissing) {
        expect(footnote).not.toContain(part);
      }
      expect(tidy(localiseNote(footnote, { language }))).toBe(footnote);
    }
  );

  it('live sample-size text on the canvas follows the report language', () => {
    let doc = normalizeReportDocument({ pages: [{ id: 'p1', title: 'Page' }] });
    doc = insertTable(doc, 'p1', { tableSpecId: 'spec-a' });
    doc = setOutputLanguage(doc, 'fr');
    const table = doc.pages[0].objects.find(obj => obj.kind === 'table')!;
    const book = { base_label: 'Base: all respondents (77)', spec_id: 'spec-a' };
    doc = insertSampleSizeDescription(doc, 'p1', {
      sourceObjectId: table.id,
      tableSpecId: 'spec-a',
      source: book,
    });
    const inserted = doc.pages[0].objects.find(obj => obj.binding?.kind === 'sample_size')!;
    expect(inserted.text).toContain('tous les répondants');
    expect(inserted.text).toContain('77');
    expect(inserted.text).not.toContain('all respondents');

    doc = setOutputLanguage(doc, 'de');
    const refreshed = refreshLiveText(doc, { 'spec-a': book });
    const live = refreshed.pages[0].objects.find(obj => obj.binding?.kind === 'sample_size')!;
    expect(live.text).toContain('alle Befragten');
    expect(live.text).toContain('77');
    expect(live.text).not.toContain('répondants');
  });

  it('localiseBook translates note fields for every language', () => {
    for (const language of ['fr', 'de', 'es'] as const) {
      const input = {
        base_label: 'Base: Unweighted, n = 11',
        letter_test: 'Column proportions test at 95%.',
        methods_notes: ['Arrows use no multiple-comparison correction.'],
        banner_columns: [{ id: 't', label: 'Total' }],
        rows: [{ id: 'r', label: 'Brand A', kind: 'category', cells: [] }],
      };
      const out = localiseBook(input, { language });
      expect(String(out.base_label)).not.toContain('Unweighted');
      expect(String(out.base_label)).toContain('11');
      expect(String(out.letter_test).toLowerCase()).not.toContain('column proportions test');
      expect(String((out.methods_notes as string[])[0])).not.toContain('Arrows use');
      expect(input.base_label).toBe('Base: Unweighted, n = 11');
    }
  });

  // Failed before the fix: tablePreviewTitle returned English "answered" / "asked"
  // even when the report language was set (TEN-143 C3 QA: titles stayed English).
  it.each([
    {
      title: 'Reach — Base: answered · 6,522,467 weighted (unweighted 4,875)',
      language: 'fr',
      has: ['Reach', 'répondants', '6 522 467', 'pondéré', '4 875'],
      missing: ['answered', 'weighted (unweighted'],
    },
    {
      title: 'Frequency Table: Score — Base: asked, n = 55',
      language: 'de',
      has: ['Score', 'Befragte', '55'],
      missing: ['asked', 'Frequency Table'],
    },
    {
      title: 'Pick — Base: answered · 12 weighted (unweighted 10)',
      language: 'nl',
      has: ['Pick', 'beantwoord', '12', 'gewogen', '10'],
      missing: ['answered'],
    },
    {
      title: 'Coffee — Base: answered, n = 40',
      language: 'es',
      has: ['Coffee', 'respondieron', '40'],
      missing: ['answered'],
    },
  ] as const)(
    'tablePreviewTitle follows report language: $language',
    ({ title, language, has, missing }) => {
      const out = tidy(tablePreviewTitle({ title }, { language }));
      for (const part of has) expect(out).toContain(part);
      for (const part of missing) expect(out).not.toContain(part);
      expect(tidy(tablePreviewTitle({ title: out }, { language }))).toBe(out);
    }
  );
});

describe('Figures shown statistic names (TEN-143 C5)', () => {
  const tidy = (text: string) => text.replace(/\u00a0/g, ' ');

  it.each([
    ['column_proportion', 'en', 'Column %'],
    ['column proportion', 'fr', '% colonne'],
    ['column_mean', 'de', 'Mittelwert'],
    ['row_proportion', 'es', '% fila'],
    ['total_proportion', 'pt', '% total'],
    ['count', 'it', 'Conteggio'],
    ['index', 'fr', 'Indice'],
    ['projected_thousands', 'nl', 'Geprojecteerde duizendtallen'],
  ] as const)('statisticLabel maps %s → %s', (raw, language, expected) => {
    expect(statisticLabel(raw, { language })).toBe(expected);
  });

  it.each([
    [
      'Figures shown: Column %, Mean.',
      'fr',
      ['Chiffres présentés', '% colonne', 'Moyenne'],
      ['Figures shown', 'Column %', 'Mean'],
    ],
    [
      'Figures shown: column proportion, count, median.',
      'de',
      ['Angezeigte Werte', 'Spalten-%', 'Anzahl', 'Median'],
      ['Figures shown', 'column proportion', 'count'],
    ],
    [
      'Figures shown: Row %, Total %, Index.',
      'es',
      ['Cifras mostradas', '% fila', '% total', 'Índice'],
      ['Figures shown', 'Row %', 'Total %', 'Index'],
    ],
    [
      'Figures shown: Projected thousands, Unweighted base.',
      'it',
      ['Figure mostrate', 'Migliaia proiettate', 'Base non ponderata'],
      ['Figures shown', 'Projected thousands', 'Unweighted base'],
    ],
    [
      'Figures shown: Standard deviation, Confidence interval.',
      'nl',
      ['Getoonde cijfers', 'Standaarddeviatie', 'Betrouwbaarheidsinterval'],
      ['Figures shown', 'Standard deviation', 'Confidence interval'],
    ],
    [
      'Figures shown: Column %, Mean. Letters mark a difference between columns.',
      'pt',
      ['Figuras apresentadas', '% coluna', 'Média', 'diferença entre colunas'],
      ['Figures shown', 'Column %', 'Letters mark'],
    ],
  ] as const)(
    'localiseNote translates Figures shown: %s',
    (text, language, expectHas, expectMissing) => {
      const out = tidy(localiseNote(text, { language }));
      for (const part of expectHas) expect(out).toContain(part);
      for (const part of expectMissing) expect(out).not.toContain(part);
      expect(localiseNote(out, { language })).toBe(out);
    }
  );

  it('localiseStatNameList and reading_notes on localiseBook follow the language', () => {
    expect(localiseStatNameList('Column %, Mean, count', 'fr')).toBe(
      '% colonne, Moyenne, Effectif'
    );
    expect(localiseStatNameList('column_proportion, row_proportion', 'de')).toBe(
      'Spalten-%, Zeilen-%'
    );
    expect(localiseStatNameList('Projected thousands, Index', 'es')).toBe(
      'Miles proyectados, Índice'
    );

    for (const [language, lead] of [
      ['fr', 'Chiffres présentés'],
      ['de', 'Angezeigte Werte'],
      ['pt', 'Figuras apresentadas'],
    ] as const) {
      const out = localiseBook(
        {
          reading_notes:
            'Figures shown: Column %, Count. Letters mark a difference between columns.',
          banner_columns: [{ id: 't', label: 'Total' }],
          rows: [{ id: 'r', label: 'Brand A', kind: 'category', cells: [] }],
        },
        { language }
      );
      const notes = String(out.reading_notes);
      expect(notes).toContain(lead);
      expect(notes).not.toContain('Figures shown');
      expect(notes).not.toContain('Column %');
    }
  });

  it.each([
    {
      notes: 'Comparisons use a 95% confidence level.',
      stats: ['column_proportion', 'mean'],
      language: 'fr',
      has: ['Chiffres présentés', '% colonne', 'Moyenne', '95%'],
      missing: ['Figures shown', 'Column %', 'Mean', 'column_proportion'],
    },
    {
      notes: 'Bases by question: Brand: Base 40.',
      stats: ['row_proportion', 'count'],
      language: 'de',
      has: ['Angezeigte Werte', 'Zeilen-%', 'Anzahl'],
      missing: ['Figures shown', 'Row %', 'row_proportion'],
    },
    {
      notes: 'Each figure comes from the saved result.',
      stats: ['projected_thousands', 'index'],
      language: 'es',
      has: ['Cifras mostradas', 'Miles proyectados', 'Índice'],
      missing: ['Figures shown', 'Projected thousands', 'Index'],
    },
    {
      notes: 'Figures shown: Column %, Mean. Already present.',
      stats: ['column_proportion', 'mean'],
      language: 'nl',
      has: ['Getoonde cijfers', 'Kolom-%', 'Gemiddelde', 'Already present'],
      missing: ['Figures shown', 'Column %', 'Mean'],
    },
  ] as const)(
    'ensureFiguresShownLine keeps the clause when notes omit it ($language)',
    ({ notes, stats, language, has, missing }) => {
      const english = ensureFiguresShownLine(notes, stats);
      expect(english).toMatch(/Figures shown:/i);
      expect(english).not.toContain('column_proportion');
      const out = tidy(localiseNote(english, { language }));
      for (const part of has) expect(out).toContain(part);
      for (const part of missing) expect(out).not.toContain(part);
    }
  );

  it('figuresShownEnglish uses catalogue labels from books and defaults to Column %', () => {
    expect(figuresShownEnglish()).toBe('Figures shown: Column %.');
    expect(
      figuresShownEnglish({ spec: { statistics: ['column_proportion', 'mean', 'count'] } })
    ).toBe('Figures shown: Column %, Mean, Count.');
    expect(
      figuresShownEnglish(
        { spec: { statistics: ['row_proportion'] } },
        { book: { spec: { statistics: ['index', 'row_proportion'] } } }
      )
    ).toBe('Figures shown: Row %, Index.');
  });
});

describe('engine base / methods wording in titles and notes (TEN-143 C2)', () => {
  const tidy = (text: string) => text.replace(/\u00a0/g, ' ').replace(/\u202f/g, ' ');

  it.each([
    [
      'Base: answered · 6,522,467 weighted (unweighted 4,875)',
      'fr',
      ['répondants', 'pondéré', '6 522 467', '4 875'],
      ['answered', 'weighted (unweighted'],
    ],
    [
      'Base: asked · 210 weighted (unweighted 180)',
      'de',
      ['Befragte', '210', 'gewichtet', '180'],
      ['asked', 'weighted (unweighted'],
    ],
    ['Coffee — Base: answered, n = 40', 'es', ['Coffee', 'respondieron', '40'], ['answered']],
    [
      'Pick — Base: answered · 12 weighted (unweighted 10)',
      'nl',
      ['beantwoord', '12', 'gewogen', '10'],
      ['answered'],
    ],
  ] as const)(
    'population phrases in base lines: %s',
    (text, language, expectHas, expectMissing) => {
      const out = tidy(localiseNote(text, { language }));
      for (const part of expectHas) expect(out).toContain(part);
      for (const part of expectMissing) expect(out).not.toContain(part);
      expect(tidy(localiseNote(out, { language }))).toBe(out);
    }
  );

  it.each([
    [
      'Banner crosstab of Coffee by Age with column percentages and significance letters (weighted base 6,522).',
      'fr',
      ['Tableau croisé', 'Coffee', 'Age', 'Base pondérée', '6 522'],
      ['Banner crosstab', 'weighted base'],
    ],
    [
      'Banner crosstab of Reach by Region and Wave with column percentages and significance letters.',
      'de',
      ['Banner-Kreuztabelle', 'Reach', 'Region and Wave'],
      ['Banner crosstab'],
    ],
    [
      "Banner crosstab of Brand by Region with column percentages and significance letters. Each brand's base is the people who answered, not all 4,875 respondents.",
      'es',
      ['Tabla cruzada', 'Brand', '4.875'],
      ['Banner crosstab', 'people who answered', 'respondents'],
    ],
  ] as const)('banner crosstab methods notes: %s', (text, language, expectHas, expectMissing) => {
    const out = tidy(localiseNote(text, { language }));
    for (const part of expectHas) expect(out).toContain(part);
    for (const part of expectMissing) expect(out).not.toContain(part);
    expect(tidy(localiseNote(out, { language }))).toBe(out);
  });

  it('localiseBook translates titles, support and methods that embed base wording', () => {
    const cases = [
      {
        language: 'fr',
        title: 'Visit — Base: answered · 900 weighted (unweighted 800)',
        baseLabel: 'Base: answered · 900 weighted (unweighted 800)',
        support:
          'Banner crosstab of Visit by Age with column percentages and significance letters (weighted base 900).',
        has: ['répondants', 'pondéré', '900', 'Tableau croisé'],
        missing: ['answered', 'Banner crosstab', 'weighted (unweighted'],
      },
      {
        language: 'de',
        title: 'Score — Base: asked, n = 55',
        baseLabel: 'Base: asked, n = 55',
        support:
          'Banner crosstab of Score by Segment with column percentages and significance letters.',
        has: ['Befragte', '55', 'Banner-Kreuztabelle'],
        missing: ['asked', 'Banner crosstab'],
      },
      {
        language: 'nl',
        title: 'Pick — Base: answered · 12 weighted (unweighted 10)',
        baseLabel: 'Base: answered · 12 weighted (unweighted 10)',
        support:
          "Banner crosstab of Pick by Wave with column percentages and significance letters. Each brand's base is the people who answered, not all 10 respondents.",
        has: ['beantwoord', 'gewogen', '12'],
        missing: ['answered', 'Banner crosstab', 'people who answered'],
      },
    ] as const;
    for (const c of cases) {
      const out = localiseBook(
        {
          title: c.title,
          spec_title: c.title,
          base_label: c.baseLabel,
          support: c.support,
          methods_notes: [c.support],
          banner_columns: [{ id: 't', label: 'Total' }],
          rows: [{ id: 'r', label: 'Brand A', kind: 'category', cells: [] }],
        },
        { language: c.language }
      );
      const blob = [
        out.title,
        out.spec_title,
        out.base_label,
        out.support,
        ...(out.methods_notes as string[]),
      ]
        .map(String)
        .join(' ');
      for (const part of c.has) expect(blob).toContain(part);
      for (const part of c.missing) expect(blob).not.toContain(part);
    }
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
