import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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
});
