import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { TabSpecDialog } from './tab-spec-dialog';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(),
}));

import { flowJson } from '@/lib/flow-api';

const mockedFlowJson = flowJson as jest.MockedFunction<typeof flowJson>;

describe('TabSpecDialog', () => {
  beforeEach(() => {
    mockedFlowJson.mockReset();
  });

  it('offers a place to paste a banner code block after a matched spec', async () => {
    mockedFlowJson.mockImplementation(async (path: string) => {
      if (path.endsWith('/tab-spec/saved')) return { saved_plan: null };
      return {
        filename: 'plan.xlsx',
        n_tables: 1,
        n_matched: 1,
        n_needs_you: 0,
        tables: [
          {
            index: 1,
            title: 'Gender',
            banner_label: 'B1',
            status: 'matched',
            status_label: 'Matched',
          },
        ],
      };
    });
    const restore = stubFileReader();
    render(<TabSpecDialog datasetId="ds-1" open onOpenChange={() => undefined} />);
    chooseFile();
    expect(await screen.findByLabelText('Banner as code')).toBeInTheDocument();
    restore();
  });

  it('renders Paper 10h Build from a spec after parse', async () => {
    mockedFlowJson.mockImplementation(async (path: string) => {
      if (path.endsWith('/tab-spec/saved')) return { saved_plan: null };
      return parseReport;
    });
    const parseReport = {
      filename: 'W4 tab plan.xlsx',
      n_tables: 4,
      n_banners: 3,
      n_matched: 3,
      n_needs_you: 1,
      file_line: '4 tables · 3 banners',
      summary_line: '3 matched · 1 need you · stat tests, bases and nets taken from the spec',
      tables: [
        {
          index: 1,
          title: 'Awareness (prompted)',
          banner_label: 'Demographics',
          status: 'matched',
          status_label: 'Matched',
        },
        {
          index: 2,
          title: 'Satisfaction',
          banner_label: 'Region',
          status: 'matched',
          status_label: 'Matched',
        },
        {
          index: 4,
          title: 'Usage',
          banner_label: 'Age',
          status: 'matched',
          status_label: 'Matched',
        },
        {
          index: 3,
          title: '"Q22 recode 1-3 = Low"',
          banner_label: 'Demographics',
          status: 'needs_question',
          status_label: 'Pick question',
        },
      ],
    };

    // FileReader is used to base64 the upload; stub a tiny payload.
    const readerProto = FileReader.prototype as FileReader & {
      result: string | ArrayBuffer | null;
    };
    const originalRead = readerProto.readAsDataURL;
    readerProto.readAsDataURL = function readAsDataURL() {
      Object.defineProperty(this, 'result', {
        configurable: true,
        value: 'data:application/octet-stream;base64,Zm9v',
      });
      this.onload?.({ target: this } as ProgressEvent<FileReader>);
    };

    render(<TabSpecDialog datasetId="ds-1" open onOpenChange={() => undefined} />);

    expect(screen.getByText('Tables → Build from a spec')).toBeInTheDocument();
    expect(screen.getByText('Build tables from your spec')).toBeInTheDocument();

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(['stub'], 'W4 tab plan.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => {
      expect(screen.getByText('What Tensr read')).toBeInTheDocument();
    });
    expect(screen.getByText('Awareness (prompted)')).toBeInTheDocument();
    expect(screen.getAllByText('Matched')).toHaveLength(3);
    expect(screen.getByText('Pick question')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Build 3 tables' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Review 1' })).toBeInTheDocument();
    expect(mockedFlowJson).toHaveBeenCalledWith(
      '/datasets/ds-1/tab-spec/parse',
      expect.objectContaining({ method: 'POST' })
    );

    readerProto.readAsDataURL = originalRead;
  });

  function stubFileReader() {
    const proto = FileReader.prototype as FileReader & { result: string | ArrayBuffer | null };
    const original = proto.readAsDataURL;
    proto.readAsDataURL = function readAsDataURL() {
      Object.defineProperty(this, 'result', {
        configurable: true,
        value: 'data:application/octet-stream;base64,Zm9v',
      });
      this.onload?.({ target: this } as ProgressEvent<FileReader>);
    };
    return () => {
      proto.readAsDataURL = original;
    };
  }

  function chooseFile() {
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(['stub'], 'plan.xlsx')] } });
  }

  function checkCodeFor(label: string) {
    const field = screen.getByLabelText(label);
    const box = field.closest('.tab-spec-code');
    if (!box) throw new Error(`No code field for ${label}`);
    fireEvent.click(within(box as HTMLElement).getByRole('button', { name: 'Check code' }));
  }

  const unmatchedRow = {
    index: 1,
    title: 'Region',
    banner_label: 'Gender',
    status: 'needs_question',
    status_label: 'Pick question',
    confidence: 0,
    refusal: {
      code: 'stub_unmatched',
      reason: 'The question named here is not one question in this file.',
      raw: 'Zzz',
    },
    stub_matches: [
      {
        text: 'Zzz',
        column: null,
        confidence: 0,
        candidates: [{ column: 'region', label: 'Region', confidence: 0.6 }],
      },
    ],
    banner_matches: [{ text: 'Gender', column: 'gender', label: 'Gender', confidence: 1 }],
  };

  it('lets a person pick a question for an unmatched row before building', async () => {
    Element.prototype.scrollIntoView = jest.fn();
    const restore = stubFileReader();
    mockedFlowJson.mockImplementation(async (path: string) => {
      if (path.endsWith('/tab-spec/saved')) return { saved_plan: null };
      if (path.endsWith('/tab-spec/build')) return { n_built: 2 };
      return {
        filename: 'plan.xlsx',
        n_tables: 2,
        n_matched: 1,
        n_needs_you: 1,
        summary_line: '1 matched · 1 need you · stat tests, bases and nets taken from the spec',
        variables: [
          { column: 'region', label: 'Region' },
          { column: 'income', label: 'Household income' },
        ],
        tables: [
          {
            index: 2,
            title: 'Gender',
            banner_label: 'Region',
            status: 'matched',
            status_label: 'Matched',
            confidence: 0.98,
          },
          unmatchedRow,
        ],
      };
    });
    const onBuilt = jest.fn();
    render(
      <TabSpecDialog datasetId="ds-1" open onOpenChange={() => undefined} onBuilt={onBuilt} />
    );
    chooseFile();
    await waitFor(() => expect(screen.getByText('What Tensr read')).toBeInTheDocument());
    expect(screen.getByText(/98%/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Build 1 table' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Review 1' }));
    const picker = screen.getByLabelText('Question for “Zzz”');
    fireEvent.click(picker);
    fireEvent.click(await screen.findByText('Household income'));
    expect(screen.getByRole('button', { name: 'Build 2 tables' })).toBeInTheDocument();
    expect(screen.getByText('Picked')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Build 2 tables' }));
    await waitFor(() => expect(onBuilt).toHaveBeenCalled());
    const buildCall = mockedFlowJson.mock.calls.find(([path]) =>
      String(path).endsWith('/tab-spec/build')
    );
    const sent = JSON.parse(String((buildCall?.[1] as RequestInit).body));
    expect(sent.choices).toEqual({ '1': { stub_columns: ['income'] } });
    expect(sent.report.variables).toBeUndefined();
    restore();
  });

  it('never offers to build when nothing matched', async () => {
    const restore = stubFileReader();
    mockedFlowJson.mockImplementation(async (path: string) => {
      if (path.endsWith('/tab-spec/saved')) return { saved_plan: null };
      return {
        filename: 'plan.xlsx',
        n_tables: 1,
        n_matched: 0,
        n_needs_you: 1,
        nothing_to_build: true,
        summary_line:
          '0 matched · 1 need you · nothing will be built until each row has a question',
        variables: [{ column: 'region', label: 'Region' }],
        tables: [unmatchedRow],
      };
    });
    render(<TabSpecDialog datasetId="ds-1" open onOpenChange={() => undefined} />);
    chooseFile();
    await waitFor(() => expect(screen.getByText('What Tensr read')).toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Build tables' })).toBeDisabled();
    expect(screen.getByText(/nothing will be built/)).toBeInTheDocument();
    // The review step opens straight away with the reason and a picker.
    expect(screen.getByLabelText('Question for “Zzz”')).toBeInTheDocument();
    expect(screen.getByText(/not one question in this file/)).toBeInTheDocument();
    restore();
  });

  it.each([
    ['unsupported_base', 'Base as code', 'base', 'City(1,2)', 'base_text'],
    ['banner_logic', 'Columns as code', 'columns', 'Channel(1) OR City(3)', 'banner_text'],
  ])(
    'checks typed %s code against the file before it is used',
    async (code, label, kind, typed, sentKey) => {
      const restore = stubFileReader();
      mockedFlowJson.mockImplementation(async (path: string) => {
        if (path.endsWith('/tab-spec/saved')) return { saved_plan: null };
        if (path.endsWith('/tab-spec/code')) {
          return typed === 'bad'
            ? { ok: false, error: 'Not an answer.' }
            : { ok: true, readable: 'City is Leeds or York' };
        }
        if (path.endsWith('/tab-spec/build')) return { n_built: 1 };
        return {
          filename: 'plan.xlsx',
          n_tables: 1,
          n_matched: 0,
          n_needs_you: 1,
          nothing_to_build: true,
          tables: [
            {
              index: 1,
              title: 'Spend',
              banner_label: 'City',
              status: 'needs_question',
              refusal: { code, reason: 'This could not be read.' },
              refusals: [{ code, reason: 'This could not be read.' }],
              stub_matches: [{ text: 'Spend', column: 'spend', confidence: 1 }],
              banner_matches: [{ text: 'City', column: 'city', confidence: 1 }],
            },
          ],
        };
      });
      render(<TabSpecDialog datasetId="ds-1" open onOpenChange={() => undefined} />);
      chooseFile();
      const field = await screen.findByLabelText(label);
      expect(screen.getByRole('button', { name: 'Build tables' })).toBeDisabled();
      fireEvent.change(field, { target: { value: typed } });
      checkCodeFor(label);
      expect(await screen.findByText('Reads as: City is Leeds or York')).toBeInTheDocument();
      const checkCall = mockedFlowJson.mock.calls.find(([path]) =>
        String(path).endsWith('/tab-spec/code')
      );
      expect(JSON.parse(String((checkCall?.[1] as RequestInit).body))).toEqual({
        code: typed,
        kind,
      });
      fireEvent.click(screen.getByRole('button', { name: 'Build 1 table' }));
      await waitFor(() =>
        expect(
          mockedFlowJson.mock.calls.some(([path]) => String(path).endsWith('/tab-spec/build'))
        ).toBe(true)
      );
      const buildCall = mockedFlowJson.mock.calls.find(([path]) =>
        String(path).endsWith('/tab-spec/build')
      );
      const sent = JSON.parse(String((buildCall?.[1] as RequestInit).body));
      expect(sent.choices['1'][sentKey]).toBe(typed);
      restore();
    }
  );

  it('accepts a whole banner as multiline columns code', async () => {
    const restore = stubFileReader();
    const typed = 'Total\nMale: Gender = Male\nFemale: Gender = Female\nUK: Region = North';
    mockedFlowJson.mockImplementation(async (path: string) => {
      if (path.endsWith('/tab-spec/saved')) return { saved_plan: null };
      if (path.endsWith('/tab-spec/code')) {
        return { ok: true, readable: 'Total, Male, Female, UK' };
      }
      if (path.endsWith('/tab-spec/build')) return { n_built: 1 };
      return {
        filename: 'plan.xlsx',
        n_tables: 1,
        n_matched: 0,
        n_needs_you: 1,
        nothing_to_build: true,
        tables: [
          {
            index: 1,
            title: 'Spend',
            banner_label: '—',
            status: 'needs_question',
            refusal: { code: 'banner_empty', reason: 'This table has no banner (columns).' },
            refusals: [{ code: 'banner_empty', reason: 'This table has no banner (columns).' }],
            stub_matches: [{ text: 'Spend', column: 'spend', confidence: 1 }],
            banner_matches: [],
          },
        ],
      };
    });
    render(<TabSpecDialog datasetId="ds-1" open onOpenChange={() => undefined} />);
    chooseFile();
    const field = await screen.findByLabelText('Columns as code');
    expect(field.tagName).toBe('TEXTAREA');
    fireEvent.change(field, { target: { value: typed } });
    checkCodeFor('Columns as code');
    expect(await screen.findByText('Reads as: Total, Male, Female, UK')).toBeInTheDocument();
    const checkCall = mockedFlowJson.mock.calls.find(([path]) =>
      String(path).endsWith('/tab-spec/code')
    );
    expect(JSON.parse(String((checkCall?.[1] as RequestInit).body))).toEqual({
      code: typed,
      kind: 'columns',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Build 1 table' }));
    await waitFor(() =>
      expect(
        mockedFlowJson.mock.calls.some(([path]) => String(path).endsWith('/tab-spec/build'))
      ).toBe(true)
    );
    const buildCall = mockedFlowJson.mock.calls.find(([path]) =>
      String(path).endsWith('/tab-spec/build')
    );
    const sent = JSON.parse(String((buildCall?.[1] as RequestInit).body));
    expect(sent.choices['1'].banner_text).toBe(typed);
    restore();
  });

  it('keeps a row waiting when the typed code does not read', async () => {
    const restore = stubFileReader();
    mockedFlowJson.mockImplementation(async (path: string) => {
      if (path.endsWith('/tab-spec/saved')) return { saved_plan: null };
      if (path.endsWith('/tab-spec/code'))
        return { ok: false, error: '“Phone” is not an answer of “Channel”.' };
      return {
        filename: 'plan.xlsx',
        n_tables: 1,
        n_matched: 0,
        n_needs_you: 1,
        nothing_to_build: true,
        tables: [
          {
            index: 1,
            title: 'Spend',
            banner_label: 'City',
            status: 'needs_question',
            refusal: { code: 'unsupported_base', reason: 'This base could not be read.' },
            refusals: [{ code: 'unsupported_base', reason: 'This base could not be read.' }],
            stub_matches: [{ text: 'Spend', column: 'spend', confidence: 1 }],
            banner_matches: [{ text: 'City', column: 'city', confidence: 1 }],
          },
        ],
      };
    });
    render(<TabSpecDialog datasetId="ds-1" open onOpenChange={() => undefined} />);
    chooseFile();
    fireEvent.change(await screen.findByLabelText('Base as code'), {
      target: { value: 'Channel(Phone)' },
    });
    checkCodeFor('Base as code');
    expect(await screen.findByText(/“Phone” is not an answer/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Build tables' })).toBeDisabled();
    restore();
  });

  it('can build the banner book from the tables it just built', async () => {
    const restore = stubFileReader();
    const exportBook = jest.fn(
      async (
        _ds: string,
        _bookId: string,
        _stem: string,
        _body: unknown,
        opts?: { format?: string }
      ) => {
        const format = opts?.format || 'xlsx';
        return { exportId: `e-${format}`, filename: `plan-banner-book.${format}` };
      }
    );
    jest.doMock('@/components/flow/export-dialog', () => ({
      bannerBookFileStem: (label?: string) => label || 'banner-book',
    }));
    jest.doMock('@/lib/banner-book-job', () => ({
      exportBannerBookAndDownload: exportBook,
    }));
    mockedFlowJson.mockImplementation(async (path: string) => {
      if (path.endsWith('/tab-spec/saved')) return { saved_plan: null };
      if (path.endsWith('/tab-spec/build')) {
        return { n_built: 2, built: [{ spec_id: 's1' }, { spec_id: 's2' }] };
      }
      if (path.endsWith('/banner-books') || path.includes('/banner-books')) {
        return { book: { id: 'book-1' } };
      }
      return {
        filename: 'plan.xlsx',
        n_tables: 2,
        n_matched: 2,
        n_needs_you: 0,
        tables: [
          { index: 1, title: 'Gender', banner_label: 'Region', status: 'matched' },
          { index: 2, title: 'Age', banner_label: 'Region', status: 'matched' },
        ],
      };
    });
    const onBuilt = jest.fn();
    render(
      <TabSpecDialog datasetId="ds-1" open onOpenChange={() => undefined} onBuilt={onBuilt} />
    );
    chooseFile();
    fireEvent.click(
      await screen.findByLabelText(/Also export Excel, Word and PowerPoint from these tables/)
    );
    fireEvent.click(screen.getByRole('button', { name: 'Build 2 tables' }));
    await waitFor(() => expect(onBuilt).toHaveBeenCalled());
    expect(exportBook).toHaveBeenCalledTimes(3);
    expect(exportBook).toHaveBeenCalledWith(
      'ds-1',
      'book-1',
      'plan',
      expect.any(Object),
      expect.objectContaining({ format: 'xlsx' })
    );
    expect(exportBook).toHaveBeenCalledWith(
      'ds-1',
      'book-1',
      'plan',
      expect.any(Object),
      expect.objectContaining({ format: 'docx' })
    );
    expect(exportBook).toHaveBeenCalledWith(
      'ds-1',
      'book-1',
      'plan',
      expect.any(Object),
      expect.objectContaining({ format: 'pptx' })
    );
    expect(onBuilt.mock.calls[0][0].banner_book_file).toBe('plan-banner-book.xlsx');
    expect(onBuilt.mock.calls[0][0].banner_book_files).toEqual([
      'plan-banner-book.xlsx',
      'plan-banner-book.docx',
      'plan-banner-book.pptx',
    ]);
    jest.dontMock('@/components/flow/export-dialog');
    jest.dontMock('@/lib/banner-book-job');
    restore();
  });

  it('re-runs the saved plan in one click and lists what changed', async () => {
    mockedFlowJson.mockImplementation(async (path: string, init?: RequestInit) => {
      if (path.endsWith('/tab-spec/saved')) {
        return { saved_plan: { filename: 'W3 plan.xlsx', n_tables: 12 } };
      }
      expect(JSON.parse(String(init?.body))).toEqual({ use_saved: true });
      return {
        filename: 'W3 plan.xlsx',
        n_tables: 1,
        n_matched: 1,
        n_needs_you: 0,
        changes: [{ kind: 'changed', title: 'Region', detail: 'Columns: Gender → Gender, Age' }],
        tables: [
          {
            index: 1,
            title: 'Region',
            banner_label: 'Gender',
            status: 'matched',
            status_label: 'Matched',
          },
        ],
      };
    });
    render(<TabSpecDialog datasetId="ds-1" open onOpenChange={() => undefined} />);
    const button = await screen.findByRole('button', { name: 'Re-run saved plan' });
    expect(screen.getByText(/Saved plan · W3 plan.xlsx · 12 tables/)).toBeInTheDocument();
    fireEvent.click(button);
    await waitFor(() =>
      expect(screen.getByText('What changed since the saved plan')).toBeInTheDocument()
    );
    expect(screen.getByText(/Changed: Region\. Columns: Gender → Gender, Age/)).toBeInTheDocument();
  });

  it.each([
    ['WinCross job', 'tables.job', ['2 recodes were not applied.', 'Either sex: uses OR.']],
    ['Quantum axis', 'study.axis', ['1 axis line was not recognised and skipped.']],
    [
      'SPSS syntax',
      'run.sps',
      ['1 SELECT IF command was not applied.', 'Macros: 1 command not carried across.', 'x'],
    ],
  ])(
    'reads a dropped %s on open and says what was not carried across',
    async (kind, name, lines) => {
      mockedFlowJson.mockImplementation(async (path: string) => {
        if (path.endsWith('/tab-spec/saved')) return { saved_plan: null };
        return {
          filename: name,
          source_kind: kind,
          not_carried: lines,
          n_tables: 1,
          n_matched: 1,
          n_needs_you: 0,
          tables: [
            {
              index: 1,
              title: 'Table',
              banner_label: 'Total',
              status: 'matched',
              status_label: 'Matched',
            },
          ],
        };
      });
      const readerProto = FileReader.prototype as FileReader & {
        result: string | ArrayBuffer | null;
      };
      readerProto.readAsDataURL = function readAsDataURL() {
        Object.defineProperty(this, 'result', {
          configurable: true,
          value: 'data:application/octet-stream;base64,Zm9v',
        });
        this.onload?.({ target: this } as ProgressEvent<FileReader>);
      };
      const file = new File(['x'], name);
      render(
        <TabSpecDialog datasetId="ds-1" open initialFile={file} onOpenChange={() => undefined} />
      );
      expect(await screen.findByText(`Bring in your tables from ${kind}`)).toBeInTheDocument();
      expect(screen.getByText('Not carried across')).toBeInTheDocument();
      for (const line of lines) expect(screen.getByText(line)).toBeInTheDocument();
      const parseCalls = mockedFlowJson.mock.calls.filter(([path]) =>
        String(path).endsWith('/tab-spec/parse')
      );
      expect(parseCalls).toHaveLength(1);
      expect(JSON.parse(String(parseCalls[0][1]?.body)).filename).toBe(name);
    }
  );

  describe('labels and repeats from a setup file', () => {
    const labelsReport = (nTables: number) => ({
      filename: 'run.sps',
      source_kind: 'SPSS syntax',
      n_tables: nTables,
      n_matched: nTables,
      n_needs_you: 0,
      labels: {
        n_changes: 3,
        line: "The file's own words differ from this data for 1 question label and 2 answer labels on 1 question.",
        questions: [{ before: 'Region', after: 'UK region' }],
        answers: [],
      },
      tables: Array.from({ length: nTables }, (_, i) => ({
        index: i + 1,
        title: 'Overall satisfaction by Region',
        banner_label: 'Region',
        status: 'matched',
        status_label: 'Matched',
        ...(i > 0 ? { duplicate_of: 1 } : {}),
      })),
    });

    function open(onLabelsApplied?: jest.Mock, onBuilt?: jest.Mock, tables = 2) {
      stubFileReader();
      mockedFlowJson.mockImplementation(async (path: string) => {
        if (path.endsWith('/tab-spec/saved')) return { saved_plan: null };
        if (path.endsWith('/tab-spec/labels')) return { dataset_id: 'ds-2' };
        if (path.endsWith('/tab-spec/build')) return { n_built: 1, n_repeats: 1 };
        return labelsReport(tables);
      });
      render(
        <TabSpecDialog
          datasetId="ds-1"
          open
          initialFile={new File(['x'], 'run.sps')}
          onOpenChange={() => undefined}
          onLabelsApplied={onLabelsApplied}
          onBuilt={onBuilt}
        />
      );
    }

    it('counts a repeat once and says which table it matches', async () => {
      open(undefined, undefined, 3);
      expect(await screen.findAllByText('Same as 1')).toHaveLength(2);
      expect(screen.getByRole('button', { name: 'Build 1 table' })).toBeInTheDocument();
      expect(screen.queryByText('Labels in the file')).not.toBeInTheDocument();
    });

    it('saves the labels as a new version first, then builds the tables on it', async () => {
      const onLabelsApplied = jest.fn().mockResolvedValue(undefined);
      const onBuilt = jest.fn();
      open(onLabelsApplied, onBuilt);
      expect(await screen.findByText('Labels in the file')).toBeInTheDocument();
      expect(screen.getByText('Region → UK region')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Build 1 table' }));
      await waitFor(() => expect(onBuilt).toHaveBeenCalled());
      expect(onLabelsApplied).toHaveBeenCalledWith('ds-2', 'ds-1', 3);
      const paths = mockedFlowJson.mock.calls.map(([path]) => String(path));
      expect(paths.indexOf('/datasets/ds-1/tab-spec/labels')).toBeLessThan(
        paths.indexOf('/datasets/ds-2/tab-spec/build')
      );
      expect(onBuilt.mock.calls[0][0].labels_applied).toBe(3);
    });

    it('builds on the open file when the labels are switched off', async () => {
      const onLabelsApplied = jest.fn();
      const onBuilt = jest.fn();
      open(onLabelsApplied, onBuilt);
      fireEvent.click(await screen.findByRole('checkbox', { name: /Use these labels/ }));
      fireEvent.click(screen.getByRole('button', { name: 'Build 1 table' }));
      await waitFor(() => expect(onBuilt).toHaveBeenCalled());
      expect(onLabelsApplied).not.toHaveBeenCalled();
      expect(
        mockedFlowJson.mock.calls.some(([path]) => String(path).endsWith('/tab-spec/labels'))
      ).toBe(false);
      expect(mockedFlowJson).toHaveBeenCalledWith(
        '/datasets/ds-1/tab-spec/build',
        expect.anything()
      );
    });

    it('applies labels alone when the file had no tables', async () => {
      const onLabelsApplied = jest.fn().mockResolvedValue(undefined);
      const onBuilt = jest.fn();
      open(onLabelsApplied, onBuilt, 0);
      fireEvent.click(await screen.findByRole('button', { name: 'Apply labels' }));
      await waitFor(() => expect(onBuilt).toHaveBeenCalled());
      expect(onLabelsApplied).toHaveBeenCalledWith('ds-2', 'ds-1', 3);
      expect(
        mockedFlowJson.mock.calls.some(([path]) => String(path).endsWith('/tab-spec/build'))
      ).toBe(false);
    });
  });
});
