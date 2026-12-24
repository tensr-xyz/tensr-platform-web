import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { InterviewExportDialog, interviewExportFilename } from './interview-export-dialog';

jest.mock('@/lib/flow-api', () => ({
  flowFetch: jest.fn(),
}));

jest.mock('@/lib/table-check-xlsx', () => ({
  downloadBlobFile: jest.fn(),
}));

import { flowFetch } from '@/lib/flow-api';
import { downloadBlobFile } from '@/lib/table-check-xlsx';

const mockFetch = flowFetch as jest.MockedFunction<typeof flowFetch>;
const mockSave = downloadBlobFile as jest.MockedFunction<typeof downloadBlobFile>;

describe('InterviewExportDialog (I13 / TEN-307 C94)', () => {
  beforeEach(() => {
    mockFetch.mockReset();
    mockSave.mockReset();
    mockFetch.mockResolvedValue({
      ok: true,
      blob: async () => new Blob(['xlsx-bytes'], { type: 'application/vnd.ms-excel' }),
    } as Response);
  });

  it('names single and multi exports', () => {
    expect(interviewExportFilename(['coded_passages'])).toBe('interview-passages.xlsx');
    expect(interviewExportFilename(['quotes_deck'])).toBe('interview-quotes.pptx');
    expect(interviewExportFilename(['coded_passages', 'quotes_deck'])).toBe('interview-export.zip');
    expect(interviewExportFilename(['transcripts_docx'])).toBe('transcripts.zip');
  });

  it('offers transcripts and posts that kind from Export interviews', async () => {
    const blob = new Blob(['zip'], { type: 'application/zip' });
    mockFetch.mockResolvedValue({
      ok: true,
      blob: async () => blob,
    } as Response);
    Object.defineProperty(URL, 'createObjectURL', {
      value: jest.fn(() => 'blob:test'),
      writable: true,
    });
    Object.defineProperty(URL, 'revokeObjectURL', { value: jest.fn(), writable: true });

    render(
      <InterviewExportDialog
        open
        onOpenChange={() => undefined}
        projectId="proj-1"
        interviewCount={2}
      />
    );
    expect(screen.getByLabelText(/Transcripts · \.docx/i)).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText(/Coded passages/i));
    fireEvent.click(screen.getByLabelText(/Quotes · \.pptx/i));
    fireEvent.click(screen.getByLabelText(/Transcripts · \.docx/i));
    fireEvent.click(screen.getByRole('button', { name: /Export 1 file/i }));

    await waitFor(() => expect(mockFetch).toHaveBeenCalled());
    expect(mockFetch).toHaveBeenCalledWith(
      '/api/projects/proj-1/interviews/export',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ kinds: ['transcripts_docx'] }),
      })
    );
  });

  it('saves the file body the export route returns', async () => {
    const onOpenChange = jest.fn();
    render(
      <InterviewExportDialog
        open
        onOpenChange={onOpenChange}
        projectId="proj-1"
        interviewCount={12}
      />
    );

    expect(screen.getByText(/12 interviews · pseudonyms on/)).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText(/Quotes · \.pptx/i));
    fireEvent.click(screen.getByRole('button', { name: /Export 1 file/i }));

    await waitFor(() => expect(mockFetch).toHaveBeenCalled());
    expect(mockFetch).toHaveBeenCalledWith(
      '/api/projects/proj-1/interviews/export',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ kinds: ['coded_passages'] }),
      })
    );
    await waitFor(() => expect(mockSave).toHaveBeenCalled());
    expect(mockSave.mock.calls[0][0]).toBe('interview-passages.xlsx');
    expect(mockSave.mock.calls[0][1]).toBeInstanceOf(Blob);
    expect(mockSave.mock.calls[0][1].size).toBeGreaterThan(0);
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });

  it('renders shared Cancel and Export actions', () => {
    render(<InterviewExportDialog open onOpenChange={() => undefined} projectId="p" />);
    expect(screen.getByRole('button', { name: /Cancel/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Export 2 files/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/Coded passages/i)).toBeInTheDocument();
  });
});
