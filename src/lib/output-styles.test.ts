import { documentStyled, styledTable, type RunDocument } from '@/components/flow/run-document';
import { tableToStyledHtml } from '@/utils/apa-clipboard';
import {
  OUTPUT_STYLES,
  OUTPUT_STYLE_ORDER,
  type OutputStyleId,
  citationLines,
  formatPValue,
  formatStatNumber,
  getOutputStyle,
  outputStyleSwitchedNote,
  pPhrase,
  parseOutputStyleQualifier,
  parseOutputStyleRequest,
  referenceSection,
  reportedResultFromMetrics,
  resolveOutputStyleId,
  restyleColumnHeaders,
  restylePValueCells,
  restyleProseP,
  resultsSentence,
  roundCells,
  styleChartSvg,
  tableCaption,
} from '@/lib/output-styles';
import {
  adoptProjectOutputStyle,
  chosenOutputStyle,
  loadOutputStyle,
  saveOutputStyle,
  saveProjectOutputStyle,
} from '@/lib/output-preferences';
import { flowJson } from '@/lib/flow-api';

jest.mock('@/lib/flow-api', () => ({ flowJson: jest.fn(() => Promise.resolve({})) }));

function documentWith(tables: RunDocument['tables'], summary = ''): RunDocument {
  return {
    title: 'Run',
    op: 'ttest',
    summary,
    base: 60,
    createdAt: '',
    tables,
    checks: [],
    script: '',
  };
}

describe('style names', () => {
  it.each([
    ['APA 7', 'apa7'],
    ['apa', 'apa7'],
    ['Harvard', 'harvard'],
    ['harvard style', 'harvard'],
    ['MLA', 'mla'],
    ['Chicago', 'chicago'],
    ['SPSS-style', 'spss'],
    ['SPSS style table', 'spss'],
  ])('%s resolves to %s', (spoken, id) => {
    expect(resolveOutputStyleId(spoken)).toBe(id);
  });

  it.each([null, undefined, '', 'client', 'plain', 'vancouver', 7])(
    '%p is not an academic style',
    value => {
      expect(resolveOutputStyleId(value)).toBeNull();
      expect(getOutputStyle(value).id).toBe('apa7');
    }
  );
});

describe('p values and numbers', () => {
  it.each([
    ['apa7', 0.0234, '.023'],
    ['apa7', 0.00004, '< .001'],
    ['harvard', 0.0234, '0.023'],
    ['harvard', 0.0004, '< 0.001'],
    ['mla', 0.5, '0.500'],
    ['chicago', 0.049, '0.049'],
    ['spss', 0.0234, '.023'],
    ['spss', 0.00004, '.000'],
    ['apa7', Number.NaN, '—'],
    ['apa7', null, '—'],
  ])('%s prints %p as %s', (style, p, expected) => {
    expect(formatPValue(p, style)).toBe(expected);
  });

  it.each([
    ['apa7', 0.023, 'p = .023'],
    ['apa7', 0.0001, 'p < .001'],
    ['harvard', 0.023, 'p = 0.023'],
    ['spss', 0.0001, 'Sig. (2-tailed) = .000'],
  ])('%s prose p', (style, p, expected) => {
    expect(pPhrase(p, style)).toBe(expected);
  });

  it('drops the leading zero only for bounded statistics in APA and SPSS', () => {
    expect(formatStatNumber(0.386, 'apa7', { bounded: true })).toBe('.39');
    expect(formatStatNumber(0.386, 'harvard', { bounded: true })).toBe('0.39');
    expect(formatStatNumber(0.386, 'apa7')).toBe('0.39');
    expect(formatStatNumber(3.14159, 'spss')).toBe('3.142');
    expect(formatStatNumber(3.14159, 'apa7', { decimals: 4 })).toBe('3.1416');
    expect(formatStatNumber(-0.004, 'apa7')).toBe('0.00');
  });
});

describe('results sentence', () => {
  it.each([
    [
      'apa7',
      {
        statistic: 't',
        value: 2.314,
        df: 98,
        p: 0.0231,
        effects: [['d', 0.46]] as Array<[string, number]>,
      },
      't(98) = 2.31, p = .023, d = 0.46',
    ],
    [
      'harvard',
      {
        statistic: 't',
        value: 2.314,
        df: 98,
        p: 0.0231,
        effects: [['d', 0.46]] as Array<[string, number]>,
      },
      't(98) = 2.31, p = 0.023, d = 0.46',
    ],
    [
      'apa7',
      {
        statistic: 'F',
        value: 4.5,
        df: [2, 117],
        p: 0.0004,
        effects: [['η²', 0.071]] as Array<[string, number]>,
      },
      'F(2, 117) = 4.50, p < .001, η² = .07',
    ],
    [
      'mla',
      {
        statistic: 'F',
        value: 4.5,
        df: [2, 117],
        p: 0.0004,
        effects: [['η²', 0.071]] as Array<[string, number]>,
      },
      'F(2, 117) = 4.50, p < 0.001, η² = 0.07',
    ],
    [
      'chicago',
      { statistic: 'χ²', value: 7.8, df: 3, p: 0.0503, n: 240 },
      'χ²(3, N = 240) = 7.80, p = 0.050',
    ],
    ['apa7', { statistic: 'r', value: 0.42, df: 58, p: 0.001 }, 'r(58) = .42, p = .001'],
    [
      'spss',
      { statistic: 't', value: 2.314, df: 98, p: 0.0231 },
      't = 2.314, df = 98, Sig. (2-tailed) = .023',
    ],
  ])('%s: %#', (style, input, expected) => {
    expect(resultsSentence(style, input)).toBe(expected);
  });

  it('italicises symbols only where the style does', () => {
    const input = { statistic: 't', value: 2, df: 10, p: 0.07 };
    expect(resultsSentence('apa7', { ...input, markup: 'html' })).toBe(
      '<i>t</i>(10) = 2.00, <i>p</i> = .070'
    );
    expect(resultsSentence('harvard', { ...input, markup: 'markdown' })).toBe(
      '*t*(10) = 2.00, *p* = 0.070'
    );
    expect(resultsSentence('spss', { ...input, markup: 'html' })).toBe(
      't = 2.000, df = 10, Sig. (2-tailed) = .070'
    );
  });
});

describe('captions and references', () => {
  it.each([
    ['apa7', ['Table 3', 'Mean score']],
    ['harvard', ['Table 3: Mean score', '']],
    ['mla', ['Table 3. Mean score', '']],
    ['chicago', ['Table 3. Mean score', '']],
    ['spss', ['Mean score', '']],
  ])('%s caption', (style, expected) => {
    expect(tableCaption(style, 3, 'Mean score')).toEqual(expected);
  });

  it('gives every style a software line and an R check line', () => {
    for (const id of OUTPUT_STYLE_ORDER) {
      const lines = citationLines(id, { year: 2026, accessed: '2 December 2026' });
      expect(lines).toHaveLength(2);
      expect(lines[0]).toContain('Tensr');
      expect(lines[1]).toContain('R');
      expect(lines.join(' ')).toContain('2026');
    }
    expect(citationLines('apa7', { year: 2026 })[1]).toMatch(/^R Core Team\. \(2026\)\./);
    expect(citationLines('harvard', { year: 2026, accessed: '2 December 2026' })[1]).toContain(
      'Accessed'
    );
    expect(referenceSection('mla').heading).toBe('Works cited');
  });
});

describe('a result changes style without re-running', () => {
  const columns = ['Group', 'n', 'M', 'SD', 't', 'p'];
  const rows = [
    ['A', '30', '5.2', '1.1', '2.10', '.040'],
    ['B', '30', '4.6', '1.3', '0.50', '< .001'],
    ['C', '28', '4.1', '1.0', '3.00', '0.5'],
  ];

  it('re-prints p value columns in each style', () => {
    expect(restylePValueCells(rows, columns, 'harvard').map(row => row[5])).toEqual([
      '0.040',
      '< 0.001',
      '0.500',
    ]);
    expect(restylePValueCells(rows, columns, 'spss').map(row => row[5])).toEqual([
      '.040',
      '.000',
      '.500',
    ]);
    expect(restylePValueCells(rows, columns, 'apa7').map(row => row[5])).toEqual([
      '.040',
      '< .001',
      '.500',
    ]);
    expect(restylePValueCells(rows, ['Group', 'n'], 'spss')).toBe(rows);
  });

  it('names the p column the way the style does', () => {
    expect(restyleColumnHeaders(columns, 'spss')).toEqual(['Group', 'n', 'M', 'SD', 't', 'Sig.']);
    expect(restyleColumnHeaders(['p-value', 'n'], 'apa7')).toEqual(['p', 'n']);
  });

  it('re-rounds decimals only for measures, never counts or p values', () => {
    const out = roundCells(rows, columns, 1);
    expect(out[0]).toEqual(['A', '30', '5.2', '1.1', '2.1', '.040']);
    expect(roundCells(rows, columns, 3)[0].slice(2, 5)).toEqual(['5.200', '1.100', '2.100']);
    expect(roundCells(rows, columns, null)).toBe(rows);
  });

  it.each([
    [
      'The groups differed, F = 4.20, p = 0.040.',
      'harvard',
      'The groups differed, F = 4.20, p = 0.040.',
    ],
    [
      'The groups differed, F = 4.20, p = 0.040.',
      'apa7',
      'The groups differed, F = 4.20, p = .040.',
    ],
    ['Result: p < .001 overall', 'harvard', 'Result: p < 0.001 overall'],
    ['Result: p < 0.001 overall', 'spss', 'Result: Sig. (2-tailed) = .000 overall'],
    ['No p value here, p-hacking is bad', 'apa7', 'No p value here, p-hacking is bad'],
  ])('prose p in %p as %s', (input, style, expected) => {
    expect(restyleProseP(input, style)).toBe(expected);
  });

  it('copies a document with captions, a styled note and references', () => {
    const doc = documentWith(
      [
        { title: 'Group statistics', columns, rows },
        { title: 'Second table', columns: ['k', 'v'], rows: [['a', '1']] },
      ],
      'Groups differed, p = .040.'
    );
    const today = new Date(2026, 11, 2);
    const harvard = documentStyled(doc, 'harvard', { today });
    expect(harvard).toContain('Table 1: Group statistics');
    expect(harvard).toContain('Table 2: Second table');
    expect(harvard).toContain('Source: Groups differed, p = 0.040.');
    expect(harvard).toContain('Reference list');
    expect(harvard).toContain('Accessed: 2 December 2026');
    const apa = documentStyled(doc, 'apa7', { today });
    expect(apa).toContain('Table 1\nGroup statistics');
    expect(apa).toContain('Note. Groups differed, p = .040.');
    expect(apa).toContain('References');
    expect(documentStyled(doc, 'apa7', { references: false })).not.toContain('R Core Team');
    expect(documentStyled(documentWith([]), 'mla')).not.toContain('Works cited');
    const spss = documentStyled(doc, 'spss', { decimals: 1 });
    expect(spss).toContain('Sig.');
    expect(spss).toContain('A\t30\t5.2\t1.1\t2.1\t.040');
  });

  it('styles one table for the preview', () => {
    const shown = styledTable({ title: 't', columns, rows }, 'harvard', { decimals: 0 });
    expect(shown.rows[0]).toEqual(['A', '30', '5', '1', '2', '0.040']);
    const spss = styledTable({ title: 't', columns, rows }, 'spss');
    expect(spss.columns[5]).toBe('Sig.');
    expect(spss.rows[1][5]).toBe('.000');
    expect(spss.rows[0].slice(0, 5)).toEqual(rows[0].slice(0, 5));
  });
});

describe('rich table copy', () => {
  const table = {
    title: 'Means',
    columns: ['Brand', 'n', 'M', 'SD', 'df', 'p'],
    rows: [['A', '10', '1.5', '0.2', '9', '.040']],
  };

  it('uses horizontal rules with italic symbols in APA 7', () => {
    const html = tableToStyledHtml(table, 'apa7', { number: 2, note: 'Weighted.' });
    expect(html).toContain('<b>Table 2</b>');
    expect(html).toContain('<i>SD</i>');
    expect(html).not.toContain('<i>df</i>');
    expect(html).not.toContain('border:1px solid');
    expect(html).toContain('border-bottom:1.5pt solid #000');
    expect(html).toContain('Times New Roman');
    expect(html).toContain('<i>Note.</i> Weighted.');
  });

  it('boxes every cell in SPSS-style and names the p column Sig.', () => {
    const html = tableToStyledHtml(table, 'spss', { number: 1 });
    expect(html).toContain('border:1px solid #000');
    expect(html).toContain('>Sig.<');
    expect(html).not.toContain('<i>SD</i>');
    expect(html).toContain('Arial');
  });

  it('prints Harvard p values with a leading zero and a joined caption', () => {
    const html = tableToStyledHtml(table, 'harvard', { number: 4, decimals: 3 });
    expect(html).toContain('Table 4: Means');
    expect(html).toContain('>0.040<');
    expect(html).toContain('>1.500<');
    expect(html).toContain('>10<');
  });

  it('escapes cell text', () => {
    const html = tableToStyledHtml({ title: 'A & B', columns: ['x'], rows: [['<b>']] }, 'mla');
    expect(html).toContain('A &amp; B');
    expect(html).toContain('&lt;b&gt;');
  });
});

describe('charts follow the style', () => {
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg"><line class="grid-line" x1="0" y1="0" x2="1" y2="1"/><text font-family="Inter" fill="#1E6B58">x</text><circle fill="#fff" stroke="#E7E6E1"/></svg>';

  it('sets the style font and removes gridlines when the style has none', () => {
    const out = styleChartSvg(svg, 'apa7');
    expect(out).not.toContain('grid-line');
    expect(out).toContain('font-family="Times New Roman, Times, serif"');
    expect(out).not.toContain('Inter');
  });

  it('keeps gridlines in SPSS-style', () => {
    expect(styleChartSvg(svg, 'spss')).toContain('grid-line');
  });

  it('converts every colour to a gray on request, in any style', () => {
    for (const id of OUTPUT_STYLE_ORDER) {
      const out = styleChartSvg(svg, id, { grayscale: true });
      const colours = out.match(/#[0-9a-f]{3,6}\b/gi) ?? [];
      expect(colours.length).toBeGreaterThan(0);
      for (const colour of colours) {
        const hex = colour.length === 4 ? colour.replace(/#(.)(.)(.)/, '#$1$1$2$2$3$3') : colour;
        expect(hex.slice(1, 3)).toBe(hex.slice(3, 5));
        expect(hex.slice(3, 5)).toBe(hex.slice(5, 7));
      }
    }
  });
});

describe('asking the agent for a style', () => {
  it.each([
    ['put that in APA 7', 'apa7'],
    ['Put those results in Harvard style please', 'harvard'],
    ['Harvard style', 'harvard'],
    ['MLA', 'mla'],
    ['switch to Chicago', 'chicago'],
    ['can you format this as an SPSS-style table', 'spss'],
    ['change the output to apa', 'apa7'],
    ['in APA 7', 'apa7'],
  ])('%p switches to %s', (message, id) => {
    expect(parseOutputStyleRequest(message)).toBe(id);
  });

  it.each([
    'What is Harvard referencing?',
    'how do I cite in MLA',
    'explain APA 7 to me',
    'run a t test',
    'what does mean mean',
    'compare means by Pos',
    '',
    'Hello',
  ])('%p is not a style switch', message => {
    expect(parseOutputStyleRequest(message)).toBeNull();
  });

  it('says what changed and that nothing was re-run', () => {
    for (const id of OUTPUT_STYLE_ORDER) {
      const note = outputStyleSwitchedNote(id);
      expect(note).toContain(OUTPUT_STYLES[id].label);
      expect(note).toContain('Nothing was re-run');
    }
  });
});

describe('an analysis ask that names a style', () => {
  it.each([
    ['satisfaction by region in APA 7 style', 'apa7', 'satisfaction by region'],
    ['show satisfaction by region in APA 7 style', 'apa7', 'show satisfaction by region'],
    [
      'run a t test of spend by gender, Harvard format',
      'harvard',
      'run a t test of spend by gender',
    ],
    ['compare brand scores across waves using MLA', 'mla', 'compare brand scores across waves'],
    [
      'crosstab of age band by usage with an SPSS-style table',
      'spss',
      'crosstab of age band by usage',
    ],
    ['correlate income and spend in Chicago style please', 'chicago', 'correlate income and spend'],
    // A write-up ask names the style without a preposition; the filler goes with it.
    [
      'Does satisfaction differ by age group? Write it up APA style',
      'apa7',
      'Does satisfaction differ by age group?',
    ],
    ['Is spend related to region? Write this up in APA 7', 'apa7', 'Is spend related to region?'],
    [
      'compare usage across three waves and write it up in Harvard',
      'harvard',
      'compare usage across three waves',
    ],
    [
      'Do men and women differ on trust? Written up as MLA',
      'mla',
      'Do men and women differ on trust?',
    ],
  ])('%p keeps the ask and takes the style', (message, id, rest) => {
    expect(parseOutputStyleQualifier(message)).toEqual({ style: id, rest });
    // It is an ask, not a switch: the analysis still runs.
    expect(parseOutputStyleRequest(message)).toBeNull();
  });

  it.each([
    'put that in APA 7',
    'Harvard style',
    'switch the results to SPSS-style tables',
    'What is Harvard referencing?',
    'average spend in Chicago',
    'what does APA 7 style look like',
    'run a t test of spend by gender',
    '',
  ])('%p is not an ask with a style', message => {
    expect(parseOutputStyleQualifier(message)).toBeNull();
  });

  it.each([
    'put those results in APA 7 for my thesis',
    'Please can you use Harvard style now',
    'change it to MLA format',
  ])('%p is still a pure switch', message => {
    expect(parseOutputStyleRequest(message)).not.toBeNull();
  });
});

describe('a chi-square reported with its sample size', () => {
  const metrics = (n: string) => [
    { label: 'χ²', value: '18.40' },
    { label: 'df', value: '4' },
    { label: 'p-value', value: '0.001' },
    { label: 'N', value: n },
  ];

  it.each([
    ['apa7', '2118', 'χ²(4, N = 2118) = 18.40, p = .001'],
    ['apa7', '2,118', 'χ²(4, N = 2118) = 18.40, p = .001'],
    ['harvard', '96', 'χ²(4, N = 96) = 18.40, p = 0.001'],
    ['spss', '350', 'χ² = 18.400, df = 4, Sig. (2-tailed) = .001'],
  ])('%s with N %s', (style, n, expected) => {
    expect(reportedResultFromMetrics(metrics(n), style)).toBe(expected);
  });

  it('leaves the sample size out of a t statistic', () => {
    expect(
      reportedResultFromMetrics(
        [
          { label: 't', value: '2.31' },
          { label: 'df', value: '98' },
          { label: 'p-value', value: '0.023' },
          { label: 'N', value: '100' },
        ],
        'apa7'
      )
    ).toBe('t(98) = 2.31, p = .023');
  });
});

describe('gridlines in a chart that does not label them', () => {
  const wrap = (inner: string) => `<svg xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;

  it.each([
    [
      'a group named for the grid',
      '<g class="recharts-cartesian-grid"><line x1="0" y1="5" x2="9" y2="5"/></g>',
    ],
    [
      'a dashed pale rule',
      '<line x1="0" y1="5" x2="90" y2="5" stroke="#e5e7eb" stroke-dasharray="3 3"/>',
    ],
    [
      'a dashed pale vertical rule',
      '<line x1="30" y1="0" x2="30" y2="90" stroke="#ddd" stroke-dasharray="2"/>',
    ],
    ['a grid id', '<path id="y-grid" d="M0 0L9 9"/>'],
  ])('removes %s', (_name, inner) => {
    const out = styleChartSvg(
      wrap(`${inner}<line x1="0" y1="0" x2="0" y2="90" stroke="#111"/>`),
      'apa7'
    );
    expect(out).not.toMatch(/grid|stroke-dasharray/);
    // The axis line stays.
    expect(out).toContain('stroke="#111"');
  });

  it('keeps solid dark rules and every line in SPSS-style', () => {
    const dashed = '<line x1="0" y1="5" x2="90" y2="5" stroke="#e5e7eb" stroke-dasharray="3 3"/>';
    expect(styleChartSvg(wrap(dashed), 'spss')).toContain('stroke-dasharray');
    const bar = '<line x1="0" y1="5" x2="90" y2="5" stroke="#333" stroke-dasharray="3 3"/>';
    expect(styleChartSvg(wrap(bar), 'apa7')).toContain('stroke="#333"');
  });
});

describe('project style', () => {
  beforeEach(() => window.localStorage.clear());

  it('is APA 7 until chosen, per project, with a fallback', () => {
    expect(loadOutputStyle('p1')).toBe('apa7');
    saveOutputStyle('harvard', 'p1');
    saveOutputStyle('spss', 'p2');
    expect(loadOutputStyle('p1')).toBe('harvard');
    expect(loadOutputStyle('p2')).toBe('spss');
    expect(loadOutputStyle('p3')).toBe('apa7');
    saveOutputStyle('mla');
    expect(loadOutputStyle('p3')).toBe('mla');
    expect(loadOutputStyle('p1')).toBe('harvard');
  });
});

describe('a style the person chose, as the assistant sees it', () => {
  beforeEach(() => window.localStorage.clear());

  it('is none until a style is picked, so APA 7 as a default is not a request', () => {
    expect(chosenOutputStyle('p1')).toBeNull();
    expect(chosenOutputStyle(null)).toBeNull();
    expect(loadOutputStyle('p1')).toBe('apa7');
  });

  it.each([
    ['harvard', 'p1', 'p1', 'harvard'],
    ['apa7', 'p1', 'p1', 'apa7'],
    ['spss', 'p1', 'p2', null],
    ['mla', null, 'p9', 'mla'],
  ])('%s saved for %s reads as %s for %s', (style, savedFor, readFor, expected) => {
    saveOutputStyle(style as OutputStyleId, savedFor);
    expect(chosenOutputStyle(readFor)).toBe(expected);
  });
});

describe('the reported result from a result’s own figures', () => {
  it.each([
    [
      'apa7',
      [
        { label: 't statistic', value: '2.314' },
        { label: 'df', value: '98' },
        { label: 'p-value', value: '0.0231' },
        { label: "Cohen's d", value: '0.4600' },
      ],
      't(98) = 2.31, p = .023, d = 0.46',
    ],
    [
      'harvard',
      [
        { label: 't statistic (Welch)', value: '-2.314' },
        { label: 'p-value (Welch)', value: '0.023' },
        { label: 'df (Welch)', value: '87.4' },
        { label: "Cohen's d", value: '0.46' },
      ],
      't(87.4) = -2.31, p = 0.023, d = 0.46',
    ],
    [
      'apa7',
      [
        { label: 'F', value: '4.5' },
        { label: 'df 1', value: '2' },
        { label: 'df 2', value: '117' },
        { label: 'p-value', value: '< .001' },
        { label: 'Eta squared', value: '0.071' },
      ],
      'F(2, 117) = 4.50, p < .001, η² = .07',
    ],
    [
      'spss',
      [
        { label: 'Chi-square', value: '7.8' },
        { label: 'df', value: '3' },
        { label: 'p-value', value: '.0503' },
      ],
      'χ² = 7.800, df = 3, Sig. (2-tailed) = .050',
    ],
  ])('%s: %#', (style, metrics, expected) => {
    expect(reportedResultFromMetrics(metrics, style)).toBe(expected);
  });

  it('writes nothing when there is no test statistic or no p value', () => {
    expect(reportedResultFromMetrics([{ label: 'Mean', value: '4.2' }], 'apa7')).toBe('');
    expect(reportedResultFromMetrics([{ label: 'F', value: '4.5' }], 'apa7')).toBe('');
    expect(reportedResultFromMetrics([{ label: 'p-value', value: '.04' }], 'apa7')).toBe('');
    expect(reportedResultFromMetrics(undefined, 'apa7')).toBe('');
  });

  it('lands in the copied text, and only when the sentence is wanted', () => {
    const doc = {
      ...documentWith([{ title: 'T', columns: ['a'], rows: [['1']] }], 'Groups differed.'),
      metrics: [
        { label: 'F', value: '4.5' },
        { label: 'df 1', value: '2' },
        { label: 'df 2', value: '117' },
        { label: 'p-value', value: '.0004' },
      ],
    };
    expect(documentStyled(doc, 'apa7')).toContain('F(2, 117) = 4.50, p < .001');
    expect(documentStyled(doc, 'mla')).toContain('F(2, 117) = 4.50, p < 0.001');
    expect(documentStyled(doc, 'apa7', { sentence: false })).not.toContain('F(2, 117)');
  });
});

describe('project style on the server', () => {
  beforeEach(() => {
    window.localStorage.clear();
    (flowJson as jest.Mock).mockClear();
  });

  it.each(['harvard', 'mla', 'chicago', 'spss'] as const)(
    'saves %s on the project too',
    async style => {
      saveProjectOutputStyle(style, 'proj-9');
      expect(loadOutputStyle('proj-9')).toBe(style);
      await new Promise(resolve => setTimeout(resolve, 0));
      expect(flowJson).toHaveBeenCalledWith(
        '/api/projects/proj-9',
        expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ output_style: style }) })
      );
    }
  );

  it('does not call the server without a project', async () => {
    saveProjectOutputStyle('harvard');
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(flowJson).not.toHaveBeenCalled();
    expect(loadOutputStyle('anything')).toBe('harvard');
  });

  it('adopts the style a project carries, but keeps a local choice over the APA default', () => {
    adoptProjectOutputStyle('p1', 'Chicago');
    expect(loadOutputStyle('p1')).toBe('chicago');
    adoptProjectOutputStyle('p2', 'apa7');
    expect(loadOutputStyle('p2')).toBe('apa7');
    saveOutputStyle('mla', 'p3');
    adoptProjectOutputStyle('p3', 'apa7');
    expect(loadOutputStyle('p3')).toBe('mla');
    adoptProjectOutputStyle('p3', 'spss');
    expect(loadOutputStyle('p3')).toBe('spss');
    adoptProjectOutputStyle('p4', 'vancouver');
    adoptProjectOutputStyle('p4', undefined);
    expect(loadOutputStyle('p4')).toBe('apa7');
  });
});
