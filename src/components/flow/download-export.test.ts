/**
 * @jest-environment jsdom
 *
 * TEN-206 C9: a stored overview export is downloaded with GET /exports/{id}.
 */
import { downloadExport } from '@/components/flow/survey-screens';

const flowFetch = jest.fn();
const downloadStartedJob = jest.fn(async () => undefined);

jest.mock('@/lib/flow-api', () => ({
  flowFetch: (...args: unknown[]) => flowFetch(...args),
  flowJson: jest.fn(),
}));

jest.mock('@/lib/dataset-job', () => ({
  downloadStartedJob: (...args: unknown[]) => downloadStartedJob(...args),
}));

describe('downloadExport', () => {
  beforeEach(() => {
    flowFetch.mockReset();
    downloadStartedJob.mockReset();
    URL.createObjectURL = jest.fn(() => 'blob:export');
    URL.revokeObjectURL = jest.fn();
  });

  it('GETs a stored export and does not start a job', async () => {
    const blob = new Blob(['pptx-bytes']);
    flowFetch.mockResolvedValue({
      ok: true,
      status: 200,
      blob: async () => blob,
    });
    const click = jest
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    await downloadExport('/exports/pptx-overview-1', 'overview.pptx');
    expect(flowFetch).toHaveBeenCalledWith('/exports/pptx-overview-1', { method: 'GET' });
    expect(downloadStartedJob).not.toHaveBeenCalled();
    expect(click).toHaveBeenCalled();
    click.mockRestore();
  });

  it('still starts a job for a dataset export path', async () => {
    await downloadExport('/datasets/d1/tables/t1/export.docx', 'table.docx');
    expect(flowFetch).not.toHaveBeenCalled();
    expect(downloadStartedJob).toHaveBeenCalledWith(
      '/datasets/d1/tables/t1/export.docx',
      'table.docx',
      undefined,
      { onProgress: undefined }
    );
  });
});
