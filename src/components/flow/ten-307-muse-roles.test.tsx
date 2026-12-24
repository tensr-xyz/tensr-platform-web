/**
 * TEN-307 QA 21 Dec Muse: Interviews edit controls stay off until the
 * signed-in role is owner or editor.
 */
import { render, screen, waitFor } from '@testing-library/react';
import { readFileSync } from 'fs';
import { join } from 'path';
import { InterviewsScreen } from './interviews-screen';
import { ParticipantsSegmentsScreen } from './participants-segments-screen';
import { InterviewGridsScreen } from './interview-grids-screen';
import { InterviewContentReportScreen } from './interview-content-report-screen';
import { ConceptsScreen } from './concepts-screen';

const flowJson = jest.fn();

jest.mock('@/lib/flow-api', () => ({
  flowJson: (...args: unknown[]) => flowJson(...args),
  flowFetch: jest.fn(),
}));

jest.mock('@/components/flow/add-interviews-dialog', () => ({
  AddInterviewsDialog: () => null,
}));

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

jest.mock('next/navigation', () => ({
  useSearchParams: () => ({ get: () => null }),
}));

jest.mock('@/components/ui/select', () => ({
  ChoiceSelect: ({
    value,
    onValueChange,
    options,
    'aria-label': ariaLabel,
  }: {
    value: string;
    onValueChange: (value: string) => void;
    options: { value: string; label: string }[];
    'aria-label'?: string;
  }) => (
    <select
      aria-label={ariaLabel}
      value={value}
      onChange={event => onValueChange(event.target.value)}
    >
      {options.map(option => (
        <option key={option.value || 'all'} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  ),
}));

describe('TEN-307 Muse interview roles', () => {
  beforeEach(() => {
    flowJson.mockReset();
    flowJson.mockResolvedValue({
      interviews: [{ id: 'iv-1', display_label: 'P01', passage_count: 1, passages_index: [] }],
      themes: [],
      count_label: '1 interview',
    });
  });

  it('hides transcript upload when the role cannot edit', async () => {
    render(<InterviewsScreen projectId="proj-1" canEdit={false} />);
    await waitFor(() => expect(screen.getByRole('option', { name: /P01/ })).toBeInTheDocument(), {
      timeout: 4000,
    });
    expect(screen.queryByText('+ Add transcripts')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Edit transcript' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Code with project frame/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Transcript tools' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Export interviews' })).toBeInTheDocument();
    expect(screen.getByLabelText('Redact names, phones, emails')).toBeDisabled();
  });

  it('hides participant edits when the role cannot edit', async () => {
    flowJson.mockResolvedValue({
      summary: '1 speaker',
      speaker_count: 1,
      participants: [{ person_id: 'p1', name: 'P01', role: 'participant', confirmed: true }],
    });
    render(<ParticipantsSegmentsScreen projectId="proj-1" canEdit={false} />);
    await waitFor(() => expect(screen.getByText('P01')).toBeInTheDocument());
    expect(screen.queryByRole('button', { name: /Merge duplicates/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Fix names or roles' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Segments from sheet' })).toBeNull();
    expect(screen.queryByLabelText('Select P01')).toBeNull();
  });

  it('hides grid, content report, and concept edits when the role cannot edit', async () => {
    flowJson.mockImplementation((path: string) => {
      if (String(path).includes('/interview-grids')) return Promise.resolve({ grids: [] });
      if (String(path).includes('/interview-content-report'))
        return Promise.resolve({ reports: [] });
      if (String(path).includes('/concepts')) return Promise.resolve({ concepts: [], cards: [] });
      return Promise.resolve({});
    });
    const grids = render(<InterviewGridsScreen projectId="proj-1" canEdit={false} />);
    await waitFor(() => expect(screen.getByText(/No grids yet/)).toBeInTheDocument());
    expect(screen.queryByRole('button', { name: 'New grid' })).toBeNull();
    grids.unmount();
    const report = render(<InterviewContentReportScreen projectId="proj-1" canEdit={false} />);
    await waitFor(() => expect(screen.getByText(/No content report yet/)).toBeInTheDocument());
    expect(screen.queryByRole('button', { name: 'Build content report' })).toBeNull();
    expect(screen.queryByLabelText('Discussion guide')).toBeNull();
    report.unmount();
    render(<ConceptsScreen projectId="proj-1" canEdit={false} />);
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Concepts' })).toBeInTheDocument()
    );
    expect(screen.queryByRole('button', { name: 'Run concept analysis' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Edit concepts' })).toBeNull();
  });

  it('lets the project shell edit only for owner or editor', () => {
    const app = readFileSync(join(__dirname, 'flow-app.tsx'), 'utf8');
    expect(app).toContain("canEdit={myRole === 'owner' || myRole === 'editor'}");
    expect(app).not.toContain("canEdit={myRole !== 'asker' && myRole !== 'viewer'}");
  });
});
