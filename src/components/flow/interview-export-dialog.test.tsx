import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { InterviewExportDialog, interviewExportFilename } from './interview-export-dialog';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(),
}));

jest.mock('@/lib/dataset-job', () => ({
  pollDatasetJob: jest.fn(),
  downloadJobFile: jest.fn(),
}));

import { flowJson } from '@/lib/flow-api';
import { downloadJobFile, pollDatasetJob } from '@/lib/dataset-job';

const mockJson = flowJson as jest.MockedFunction<typeof flowJson>;
const mockPoll = pollDatasetJob as jest.MockedFunction<typeof pollDatasetJob>;
const mockSave = downloadJobFile as jest.MockedFunction<typeof downloadJobFile>;

describe('InterviewExportDialog (I13 / TEN-307 C94)', () => {
  beforeEach(() => {
    mockJson.mockReset();
    mockPoll.mockReset();
    mockSave.mockReset();
    mockJson.mockResolvedValue({ job_id: 'job-export', status: 'pending' });
    mockPoll.mockResolvedValue({
      job_id: 'job-export',
      status: 'complete',
      download_url: 'https://files.example/interview-passages.xlsx',
      filename: 'interview-passages.xlsx',
    });
    mockSave.mockResolvedValue(undefined);
  });

  it('names single and multi exports', () => {
    expect(interviewExportFilename(['coded_passages'])).toBe('interview-passages.xlsx');
    expect(interviewExportFilename(['quotes_deck'])).toBe('interview-quotes.pptx');
    expect(interviewExportFilename(['coded_passages', 'quotes_deck'])).toBe('interview-export.zip');
    expect(interviewExportFilename(['transcripts_docx'])).toBe('transcripts.zip');
  });

  it('offers transcripts and posts that kind from Export interviews', async () => {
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

    await waitFor(() => expect(mockJson).toHaveBeenCalled());
    expect(mockJson).toHaveBeenCalledWith(
      '/api/projects/proj-1/interviews/export',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ kinds: ['transcripts_docx'] }),
      })
    );
  });

  it('polls the export job and saves the finished file', async () => {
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

    await waitFor(() => expect(mockJson).toHaveBeenCalled());
    expect(mockJson).toHaveBeenCalledWith(
      '/api/projects/proj-1/interviews/export',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ kinds: ['coded_passages'] }),
      })
    );
    await waitFor(() => expect(mockPoll).toHaveBeenCalled());
    expect(mockPoll).toHaveBeenCalledWith(
      'proj-1',
      expect.objectContaining({
        job_id: 'job-export',
        poll_url: '/api/projects/proj-1/jobs/job-export',
      })
    );
    await waitFor(() => expect(mockSave).toHaveBeenCalled());
    expect(mockSave.mock.calls[0][0]).toEqual(
      expect.objectContaining({ download_url: 'https://files.example/interview-passages.xlsx' })
    );
    expect(mockSave.mock.calls[0][1]).toBe('interview-passages.xlsx');
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });

  it('renders shared Cancel and Export actions', () => {
    render(<InterviewExportDialog open onOpenChange={() => undefined} projectId="p" />);
    expect(screen.getByRole('button', { name: /Cancel/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Export 2 files/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/Coded passages/i)).toBeInTheDocument();
  });
});
