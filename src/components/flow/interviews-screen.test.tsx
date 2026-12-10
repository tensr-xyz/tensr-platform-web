/**
 * TEN-301 C4: Interviews tab Age band filter (check line).
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { InterviewsScreen, interviewsAgeBandOptions, passageCodes } from './interviews-screen';

const flowJson = jest.fn();
const flowFetch = jest.fn();

jest.mock('@/lib/flow-api', () => ({
  flowJson: (...args: unknown[]) => flowJson(...args),
  flowFetch: (...args: unknown[]) => flowFetch(...args),
}));

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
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

describe('interviews helpers', () => {
  it('lists the codes stored on a passage', () => {
    expect(
      passageCodes(
        [
          { passage_id: 'a', code: 'Price' },
          { passage_id: 'b', code: 'Trust' },
          { passage_id: 'a', code: '' },
        ],
        'a'
      )
    ).toEqual(['Price']);
  });

  it('builds Age band filter options', () => {
    expect(interviewsAgeBandOptions(['18-34', '55+'])).toEqual([
      { value: '', label: 'Age band' },
      { value: '18-34', label: '18-34' },
      { value: '55+', label: '55+' },
    ]);
  });
});

describe('InterviewsScreen Age band filter (TEN-301 C4)', () => {
  beforeEach(() => {
    flowJson.mockReset();
    flowFetch.mockReset();
  });

  it('requests segment=Age band when the filter changes', async () => {
    flowJson.mockImplementation(async (path: string) => {
      if (String(path).includes('segment=')) {
        return {
          interviews: [
            {
              id: 'iv-young',
              filename: 'young.txt',
              passage_count: 2,
              passages_index: [],
              segments_summary: '18-34',
            },
          ],
          themes: [],
          count_label: '1 of 2 interviews',
          segment_values: { 'Age band': ['18-34', '35-54'] },
        };
      }
      return {
        interviews: [
          {
            id: 'iv-young',
            filename: 'young.txt',
            passage_count: 2,
            passages_index: [],
            segments_summary: '18-34',
          },
          {
            id: 'iv-mid',
            filename: 'mid.txt',
            passage_count: 1,
            passages_index: [],
            segments_summary: '35-54',
          },
        ],
        themes: [],
        count_label: '2 of 2 interviews',
        segment_values: { 'Age band': ['18-34', '35-54'] },
      };
    });

    render(<InterviewsScreen projectId="proj-1" />);

    await waitFor(() => expect(screen.getByLabelText('Age band')).toBeInTheDocument());
    expect(flowJson).toHaveBeenCalledWith('/api/projects/proj-1/interviews');
    fireEvent.change(screen.getByLabelText('Age band'), { target: { value: '18-34' } });

    await waitFor(() =>
      expect(
        flowJson.mock.calls.some(call =>
          /\/api\/projects\/proj-1\/interviews\?.*segment=Age(\+|%20)band&value=18-34/.test(
            String(call[0])
          )
        )
      ).toBe(true)
    );
  });

  it('opens Participants and segments (TEN-301 C31 / J3)', async () => {
    flowJson.mockImplementation(async (path: string) => {
      if (String(path).includes('interview-participants')) {
        return {
          summary: '2 speakers · 2 files · only confirmed speakers are analysed',
          speaker_count: 2,
          file_count: 2,
          participants: [
            {
              person_id: 'p1',
              name: 'Ava',
              role: 'participant',
              role_label: 'Participant',
              confirmed: true,
              confirmation_status: 'Confirmed',
              files_label: 'P01',
              voices: [{ interview_id: 'iv-young', speaker_id: 'v1' }],
            },
          ],
        };
      }
      return {
        interviews: [
          {
            id: 'iv-young',
            filename: 'young.txt',
            passage_count: 2,
            passages_index: [],
          },
        ],
        themes: [],
        count_label: '1 of 1 interviews',
        segment_values: { 'Age band': [] },
      };
    });

    render(<InterviewsScreen projectId="proj-1" />);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Participants and segments' })).toBeInTheDocument()
    );
    fireEvent.click(screen.getByRole('button', { name: 'Participants and segments' }));
    expect(
      await screen.findByRole('heading', { name: 'Participants and segments' })
    ).toBeInTheDocument();
    expect(await screen.findByText('Ava')).toBeInTheDocument();
  });
});
