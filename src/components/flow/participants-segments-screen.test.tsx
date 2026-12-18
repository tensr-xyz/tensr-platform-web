/**
 * TEN-301 C31/C32: Participants and segments (J3).
 * C31: confirm, merge, fix names. C32: sheet upload, hand/chat segments, filter.
 */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import {
  formatSegmentChip,
  isDerivedSegmentLabel,
  splitSegmentChips,
  FIX_NAMES_PLACEHOLDER,
  ParticipantsSegmentsScreen,
  availableSegmentLabels,
  groupChangesByFile,
  participantRoleLabel,
  participantStatusLabel,
  segmentFilterChoices,
  selectedChangeCount,
  visibleFixFiles,
} from './participants-segments-screen';

const flowJson = jest.fn();

jest.mock('@/lib/flow-api', () => ({
  flowJson: (...args: unknown[]) => flowJson(...args),
}));

jest.mock('@/components/ui/select', () => ({
  ChoiceSelect: ({
    value,
    onValueChange,
    options,
    'aria-label': ariaLabel,
    disabled,
  }: {
    value: string;
    onValueChange: (value: string) => void;
    options: { value: string; label: string }[];
    'aria-label'?: string;
    disabled?: boolean;
  }) => (
    <select
      aria-label={ariaLabel}
      value={value}
      disabled={disabled}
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

const page = {
  summary: '5 speakers · 3 files · only confirmed speakers are analysed',
  speaker_count: 5,
  file_count: 3,
  confirmed_count: 2,
  unconfirmed_count: 1,
  duplicate_merge_count: 2,
  segment_values: {
    Intent: ['High', 'Mid', 'Low'],
    Age: ['18–34'],
  },
  participants: [
    {
      person_id: 'p1',
      name: 'Priya',
      role: 'participant',
      role_label: 'Participant',
      confirmed: true,
      confirmation_status: 'Confirmed',
      files_label: 'P07',
      segments: { Age: '18–34', Intent: 'High' },
      segment_chips: ['Age: 18–34', 'Intent: High'],
      voices: [{ interview_id: 'i1', speaker_id: 'v1' }],
    },
    {
      person_id: 'p2',
      name: 'Speaker C',
      role: 'unknown',
      role_label: 'Unknown',
      confirmed: false,
      confirmation_status: 'Unconfirmed',
      files_label: 'P14',
      segments_label: 'Suggested: Marc (file name)',
      name_suggestion: 'Marc',
      voices: [{ interview_id: 'i2', speaker_id: 'v9' }],
    },
    {
      person_id: 'p3',
      name: 'Jess',
      role: 'participant',
      role_label: 'Participant',
      confirmed: true,
      confirmation_status: 'Confirmed',
      files_label: 'P03',
      segments: { Intent: 'Mid' },
      segment_chips: ['Intent: Mid'],
      merge_hint: 'Also "Jess" in G02 · merge?',
      voices: [{ interview_id: 'i3', speaker_id: 'v2' }],
    },
  ],
};

describe('ParticipantsSegmentsScreen helpers', () => {
  it('labels roles and confirmation for the grid', () => {
    expect(participantRoleLabel({ person_id: 'x', role: 'interviewer' })).toBe('Researcher');
    expect(participantRoleLabel({ person_id: 'x', role: 'unknown' })).toBe('Unknown');
    expect(participantStatusLabel({ person_id: 'x', confirmed: false })).toBe('Unconfirmed');
    expect(
      selectedChangeCount([
        { id: 'a', interview_id: 'i', speaker_id: 's', filename: 'a.txt', selected: true },
        { id: 'b', interview_id: 'i', speaker_id: 's', filename: 'a.txt', selected: false },
      ])
    ).toBe(1);
  });

  it('builds segment filter choices from segment_values', () => {
    expect(availableSegmentLabels(page.segment_values)).toEqual(['Intent', 'Age']);
    expect(segmentFilterChoices(page.segment_values, 'Intent')).toEqual([
      { value: '', label: 'Intent' },
      { value: 'High', label: 'High' },
      { value: 'Mid', label: 'Mid' },
      { value: 'Low', label: 'Low' },
    ]);
  });

  it('rounds raw floats and keeps derived helper chips behind More', () => {
    expect(formatSegmentChip('Trust: 0.6666666666666665')).toBe('Trust: 0.67');
    expect(formatSegmentChip('Value: -0.3333333333333335')).toBe('Value: -0.33');
    expect(isDerivedSegmentLabel('Trust (centred within respondent)')).toBe(true);
    expect(isDerivedSegmentLabel('Value (0–1)')).toBe(true);
    expect(isDerivedSegmentLabel('Age')).toBe(false);
    expect(
      splitSegmentChips([
        'Age: 18–34',
        'Trust (centred within respondent): 0.6666666666666665',
        'Value (0–1): 0.5',
      ])
    ).toEqual({
      shown: ['Age: 18–34'],
      derived: ['Trust (centred within respondent): 0.67', 'Value (0–1): 0.50'],
    });
  });
});

describe('ParticipantsSegmentsScreen', () => {
  beforeEach(() => {
    flowJson.mockReset();
    flowJson.mockResolvedValue(page);
  });

  it('opens Concepts, Grids and Content report from the Interviews nav', async () => {
    const onOpenSection = jest.fn();
    render(
      <ParticipantsSegmentsScreen
        projectId="proj-1"
        interviewCount={3}
        onOpenSection={onOpenSection}
      />
    );
    expect(await screen.findByText('Speaker C')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('participants-concepts-nav'));
    fireEvent.click(screen.getByTestId('participants-grids-nav'));
    fireEvent.click(screen.getByTestId('participants-content-report-nav'));
    expect(onOpenSection.mock.calls.map(call => call[0])).toEqual([
      'concepts',
      'grids',
      'content-report',
    ]);
    expect(screen.getByTestId('participants-concepts-nav')).not.toBeDisabled();
    expect(screen.getByTestId('participants-grids-nav')).not.toBeDisabled();
    expect(screen.getByTestId('participants-content-report-nav')).not.toBeDisabled();
  });

  it('shows survey chips and hides derived helper chips until More', async () => {
    flowJson.mockResolvedValue({
      ...page,
      participants: [
        {
          person_id: 'p1',
          name: 'Priya',
          role: 'participant',
          role_label: 'Participant',
          confirmed: true,
          confirmation_status: 'Confirmed',
          segment_chips: ['Age: 18–34', 'Trust (centred within respondent): 0.6666666666666665'],
        },
      ],
    });
    render(<ParticipantsSegmentsScreen projectId="proj-1" interviewCount={1} />);
    expect(await screen.findByText('Age: 18–34')).toBeInTheDocument();
    const more = screen.getByText('More').closest('details');
    expect(more).not.toHaveAttribute('open');
    fireEvent.click(screen.getByText('More'));
    expect(more).toHaveAttribute('open');
    expect(screen.getByText('Trust (centred within respondent): 0.67')).toBeInTheDocument();
  });

  it('loads the participants grid with Unknown and Unconfirmed states', async () => {
    render(<ParticipantsSegmentsScreen projectId="proj-1" interviewCount={3} />);
    expect(await screen.findByText('Speaker C')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Participants and segments' })).toBeInTheDocument();
    expect(screen.getByText(/only confirmed speakers are analysed/i)).toBeInTheDocument();
    expect(screen.getByText('Unknown')).toBeInTheDocument();
    expect(screen.getByText('Unconfirmed')).toBeInTheDocument();
    expect(screen.getByText(/Suggested: Marc/)).toBeInTheDocument();
    expect(screen.getByText(/Also "Jess" in G02/)).toBeInTheDocument();
  });

  it('shows Confirm N unconfirmed and posts bulk confirm', async () => {
    render(<ParticipantsSegmentsScreen projectId="proj-1" interviewCount={3} />);
    expect(await screen.findByText('Speaker C')).toBeInTheDocument();
    const confirmBtn = screen.getByRole('button', { name: /Confirm 1 unconfirmed/i });
    fireEvent.click(confirmBtn);
    await waitFor(() =>
      expect(flowJson).toHaveBeenCalledWith(
        '/api/projects/proj-1/interview-speakers/confirm',
        expect.objectContaining({
          method: 'POST',
          body: expect.stringContaining('"speaker_id":"v9"'),
        })
      )
    );
  });

  it('shows a typed mapping reason when rename preview cannot map', async () => {
    flowJson.mockImplementation((path: string) => {
      if (typeof path === 'string' && path.includes('fix-preview')) {
        return Promise.resolve({
          preview_label: 'Could not map that instruction to speaker changes.',
          change_count: 0,
          changes: [],
          reason_code: 'unmapped_instruction',
          reason:
            'Could not map that instruction to speaker changes. Try forms like “Rename NAME to NEW NAME”.',
        });
      }
      return Promise.resolve(page);
    });
    render(<ParticipantsSegmentsScreen projectId="proj-1" />);
    await screen.findByRole('heading', { name: 'Participants and segments' });
    fireEvent.click(screen.getByRole('button', { name: 'Fix names or roles' }));
    fireEvent.change(screen.getByLabelText('Fix names instruction'), {
      target: { value: 'please tidy every speaker somehow' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Preview changes' }));
    expect(await screen.findByRole('status')).toHaveTextContent(/Could not map/i);
  });

  it('previews a person-rename instruction and keeps Apply enabled for ticked rows', async () => {
    const changes = Array.from({ length: 3 }, (_, i) => ({
      id: `r${i}`,
      interview_id: `i${i}`,
      speaker_id: 'm',
      filename: `F${String(i + 1).padStart(2, '0')}.txt`,
      from_name: 'Dana',
      to_name: 'Dana Frost',
      to_role_label: 'Researcher',
      kind: 'person_rename',
      selected: true,
    }));
    flowJson.mockImplementation((path: string) => {
      if (typeof path === 'string' && path.includes('fix-preview')) {
        return Promise.resolve({
          preview_label: 'Preview · 3 files · 3 to apply',
          change_count: 3,
          changes,
        });
      }
      return Promise.resolve(page);
    });
    render(<ParticipantsSegmentsScreen projectId="proj-1" />);
    await screen.findByRole('heading', { name: 'Participants and segments' });
    fireEvent.click(screen.getByRole('button', { name: 'Fix names or roles' }));
    fireEvent.change(screen.getByLabelText('Fix names instruction'), {
      target: { value: 'rename the moderator Dana to Dana Frost in every file' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Preview changes' }));
    expect(await screen.findByText('F01.txt')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Apply 3 changes/i })).not.toBeDisabled();
  });

  it('uses a placeholder for Fix names (never a pre-filled example value)', async () => {
    render(<ParticipantsSegmentsScreen projectId="proj-1" />);
    await screen.findByRole('heading', { name: 'Participants and segments' });
    fireEvent.click(screen.getByRole('button', { name: 'Fix names or roles' }));
    const instruction = screen.getByLabelText('Fix names instruction');
    expect(instruction).toHaveValue('');
    expect(instruction).toHaveAttribute('placeholder', FIX_NAMES_PLACEHOLDER);
  });

  it('expands +N more files so every preview row can be ticked', async () => {
    const changes = Array.from({ length: 6 }, (_, i) => ({
      id: `c${i}`,
      interview_id: `i${i}`,
      speaker_id: 'm',
      filename: `F${String(i + 1).padStart(2, '0')}.txt`,
      from_name: 'Moderator',
      to_name: 'Dana Frost',
      to_role_label: 'Researcher',
      selected: true,
    }));
    flowJson.mockImplementation((path: string) => {
      if (typeof path === 'string' && path.includes('fix-preview')) {
        return Promise.resolve({
          preview_label: 'Preview · 6 files',
          change_count: 6,
          changes,
        });
      }
      return Promise.resolve(page);
    });
    render(<ParticipantsSegmentsScreen projectId="proj-1" />);
    await screen.findByRole('heading', { name: 'Participants and segments' });
    fireEvent.click(screen.getByRole('button', { name: 'Fix names or roles' }));
    fireEvent.change(screen.getByLabelText('Fix names instruction'), {
      target: { value: 'The host is Dana Frost in every transcript' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Preview changes' }));
    await screen.findByText('F01.txt');
    expect(screen.queryByText('F05.txt')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '+ 2 more files' }));
    expect(await screen.findByText('F05.txt')).toBeInTheDocument();
    expect(screen.getByText('F06.txt')).toBeInTheDocument();
  });

  it('marks already-set rows and shows an apply summary without closing the panel', async () => {
    const preview = {
      preview_label: 'Preview · 3 files · 1 already set · 2 to apply',
      change_count: 2,
      already_set_count: 1,
      merge_offer: {
        name: 'Dana Frost',
        count: 2,
        person_ids: ['p-a', 'p-b'],
        label: 'Merge duplicates · 2',
      },
      changes: [
        {
          id: 'c1',
          interview_id: 'i1',
          speaker_id: 'm',
          filename: 'F01.txt',
          from_name: 'Dana Frost',
          to_name: 'Dana Frost',
          to_role_label: 'Researcher',
          already_set: true,
          selected: false,
          status_label: 'Already set',
        },
        {
          id: 'c2',
          interview_id: 'i2',
          speaker_id: 'm',
          filename: 'F02.txt',
          from_name: 'Moderator',
          to_name: 'Dana Frost',
          to_role_label: 'Researcher',
          selected: true,
        },
        {
          id: 'c3',
          interview_id: 'i3',
          speaker_id: 'm',
          filename: 'F03.txt',
          from_name: 'Moderator',
          to_name: 'Dana Frost',
          to_role_label: 'Researcher',
          selected: true,
        },
      ],
    };
    flowJson.mockImplementation((path: string) => {
      if (typeof path === 'string' && path.includes('fix-preview')) {
        return Promise.resolve(preview);
      }
      if (typeof path === 'string' && path.includes('fix-apply')) {
        return Promise.resolve({
          applied_count: 1,
          summary: 'Applied 1 · 1 rename',
          participants: page,
        });
      }
      return Promise.resolve(page);
    });

    render(<ParticipantsSegmentsScreen projectId="proj-1" />);
    await screen.findByRole('heading', { name: 'Participants and segments' });
    fireEvent.click(screen.getByRole('button', { name: 'Fix names or roles' }));
    fireEvent.change(screen.getByLabelText('Fix names instruction'), {
      target: { value: 'The host is Dana Frost in every transcript' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Preview changes' }));
    expect(await screen.findByText('Already set')).toBeInTheDocument();
    const panel = screen.getByLabelText('Fix names or roles');
    expect(within(panel).getByRole('button', { name: 'Merge duplicates · 2' })).toBeInTheDocument();

    // Untick one actionable row → Apply 1.
    const panelBoxes = Array.from(panel.querySelectorAll('[role="checkbox"]')).filter(
      box => box.getAttribute('aria-checked') === 'true'
    );
    expect(panelBoxes.length).toBeGreaterThanOrEqual(2);
    fireEvent.click(panelBoxes[1]!);
    fireEvent.click(screen.getByRole('button', { name: /Apply 1 change/i }));
    await waitFor(() =>
      expect(flowJson).toHaveBeenCalledWith(
        '/api/projects/proj-1/interview-speakers/fix-apply',
        expect.objectContaining({
          method: 'POST',
          body: expect.stringContaining('"selected_ids":["c2"]'),
        })
      )
    );
    expect(await screen.findByText('Applied 1 · 1 rename')).toBeInTheDocument();
    expect(screen.getByLabelText('Fix names or roles')).toBeInTheDocument();
  });

  it('previews fix-names instruction and applies only ticked changes', async () => {
    const preview = {
      preview_label: 'Preview · 3 files · nothing is written until you apply',
      change_count: 3,
      changes: [
        {
          id: 'c1',
          interview_id: 'i1',
          speaker_id: 'm',
          filename: 'F01.txt',
          from_name: 'Moderator',
          to_name: 'Dana Frost',
          to_role_label: 'Researcher',
          selected: true,
        },
        {
          id: 'c2',
          interview_id: 'i2',
          speaker_id: 'm',
          filename: 'F02.txt',
          from_name: 'Moderator',
          to_name: 'Dana Frost',
          to_role_label: 'Researcher',
          selected: true,
        },
        {
          id: 'c3',
          interview_id: 'i3',
          speaker_id: 'm',
          filename: 'F03.txt',
          from_name: 'Moderator',
          to_name: 'Dana Frost',
          to_role_label: 'Researcher',
          selected: true,
        },
      ],
    };
    flowJson
      .mockResolvedValueOnce(page)
      .mockResolvedValueOnce(preview)
      .mockResolvedValueOnce({ applied_count: 2, summary: 'Applied 2 · 2 renames' })
      .mockResolvedValueOnce(page);

    render(<ParticipantsSegmentsScreen projectId="proj-1" />);
    await screen.findByRole('heading', { name: 'Participants and segments' });
    fireEvent.click(screen.getByRole('button', { name: 'Fix names or roles' }));
    expect(screen.getByLabelText('Fix names or roles')).toBeInTheDocument();

    const instruction = screen.getByLabelText('Fix names instruction');
    fireEvent.change(instruction, {
      target: { value: 'The host is Dana Frost in every transcript' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Preview changes' }));

    await waitFor(() =>
      expect(flowJson).toHaveBeenCalledWith(
        '/api/projects/proj-1/interview-speakers/fix-preview',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ instruction: 'The host is Dana Frost in every transcript' }),
        })
      )
    );

    await screen.findByText('F01.txt');
    // Untick the third change.
    const boxes = screen.getAllByRole('checkbox');
    // First three are row selects on the table... panel checkboxes come after load.
    const panelBoxes = boxes.filter(
      box => box.getAttribute('aria-checked') === 'true' && box.closest('.participants-fix-panel')
    );
    expect(panelBoxes.length).toBeGreaterThanOrEqual(3);
    fireEvent.click(panelBoxes[2]!);

    fireEvent.click(screen.getByRole('button', { name: /Apply 2 changes/i }));
    await waitFor(() =>
      expect(flowJson).toHaveBeenCalledWith(
        '/api/projects/proj-1/interview-speakers/fix-apply',
        expect.objectContaining({
          method: 'POST',
          body: expect.stringContaining('"selected_ids":["c1","c2"]'),
        })
      )
    );
    expect(await screen.findByText('Applied 2 · 2 renames')).toBeInTheDocument();
  });

  it('groups and expands fix-preview file lists', () => {
    const changes = Array.from({ length: 6 }, (_, i) => ({
      id: `c${i}`,
      interview_id: `i${i}`,
      speaker_id: 'm',
      filename: `F${i}.txt`,
    }));
    const grouped = groupChangesByFile(changes);
    expect(grouped).toHaveLength(6);
    expect(visibleFixFiles(grouped, false)).toHaveLength(4);
    expect(visibleFixFiles(grouped, true)).toHaveLength(6);
    expect(
      selectedChangeCount([
        { id: 'a', interview_id: 'i', speaker_id: 's', filename: 'a.txt', selected: true },
        {
          id: 'b',
          interview_id: 'i',
          speaker_id: 's',
          filename: 'a.txt',
          selected: true,
          already_set: true,
        },
      ])
    ).toBe(1);
  });

  it('bulk confirms selected speakers', async () => {
    flowJson
      .mockResolvedValueOnce(page)
      .mockResolvedValueOnce({ ok: true, participants: page })
      .mockResolvedValueOnce(page);
    render(<ParticipantsSegmentsScreen projectId="proj-1" />);
    await screen.findByText('Speaker C');
    fireEvent.click(screen.getByLabelText('Select Speaker C'));
    expect(screen.getByLabelText('Bulk speaker actions')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() =>
      expect(flowJson).toHaveBeenCalledWith(
        '/api/projects/proj-1/interview-speakers/confirm',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({
            voices: [{ interview_id: 'i2', speaker_id: 'v9' }],
            confirmed: true,
          }),
        })
      )
    );
  });

  it('merges two selected people', async () => {
    flowJson
      .mockResolvedValueOnce(page)
      .mockResolvedValueOnce({ ok: true, person_id: 'p1', participants: page })
      .mockResolvedValueOnce(page);
    render(<ParticipantsSegmentsScreen projectId="proj-1" />);
    await screen.findByText('Priya');
    fireEvent.click(screen.getByLabelText('Select Priya'));
    fireEvent.click(screen.getByLabelText('Select Jess'));
    fireEvent.click(screen.getByRole('button', { name: 'Merge M' }));
    await waitFor(() =>
      expect(flowJson).toHaveBeenCalledWith(
        '/api/projects/proj-1/interview-speakers/merge',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ person_ids: ['p1', 'p3'] }),
        })
      )
    );
  });

  it('uploads a 2-column sheet and filters the grid by the new segment (C32)', async () => {
    const filteredPage = {
      ...page,
      segment_values: { Intent: ['High', 'Mid', 'Low'] },
      participants: page.participants.filter(row => row.name === 'Priya'),
    };
    flowJson.mockImplementation((path: string, init?: RequestInit) => {
      if (typeof path === 'string' && path.includes('segments-from-sheet')) {
        return Promise.resolve({
          updated_count: 2,
          segment_labels: ['Intent'],
          participants: {
            ...page,
            segment_values: { Intent: ['High', 'Mid', 'Low'] },
          },
        });
      }
      if (typeof path === 'string' && path.includes('segment=Intent&value=High')) {
        return Promise.resolve(filteredPage);
      }
      return Promise.resolve(page);
    });

    render(<ParticipantsSegmentsScreen projectId="proj-1" />);
    await screen.findByText('Priya');
    fireEvent.click(screen.getByRole('button', { name: 'Segments from sheet' }));
    expect(screen.getByLabelText('Segments from sheet')).toBeInTheDocument();

    const fileInput = screen.getByLabelText('Segment sheet file');
    const file = new File(['Name,Intent\nPriya,High\nJess,Mid\n'], 'intent.csv', {
      type: 'text/csv',
    });
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() =>
      expect(flowJson).toHaveBeenCalledWith(
        '/api/projects/proj-1/interview-participants/segments-from-sheet',
        expect.objectContaining({ method: 'POST', body: expect.any(FormData) })
      )
    );

    fireEvent.change(screen.getByLabelText('Segment'), { target: { value: 'Intent' } });
    await waitFor(() => expect(screen.getByLabelText('Intent')).toBeInTheDocument());
    fireEvent.change(screen.getByLabelText('Intent'), { target: { value: 'High' } });

    await waitFor(() =>
      expect(flowJson).toHaveBeenCalledWith(
        '/api/projects/proj-1/interview-participants?segment=Intent&value=High'
      )
    );
    expect(await screen.findByText('Priya')).toBeInTheDocument();
    expect(screen.queryByText('Jess')).not.toBeInTheDocument();
  });

  it('adds segments by hand for selected people (C32)', async () => {
    flowJson.mockImplementation((path: string) => {
      if (typeof path === 'string' && path.endsWith('/segments')) {
        return Promise.resolve({ updated_count: 1, participants: page });
      }
      return Promise.resolve(page);
    });
    render(<ParticipantsSegmentsScreen projectId="proj-1" />);
    await screen.findByText('Priya');
    fireEvent.click(screen.getByLabelText('Select Priya'));
    fireEvent.click(screen.getByRole('button', { name: 'Segments S' }));
    fireEvent.change(screen.getByLabelText('Hand segment label'), {
      target: { value: 'Region' },
    });
    fireEvent.change(screen.getByLabelText('Hand segment value'), {
      target: { value: 'North' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save segments' }));
    await waitFor(() =>
      expect(flowJson).toHaveBeenCalledWith(
        '/api/projects/proj-1/interview-participants/segments',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({
            updates: [{ person_id: 'p1', segments: { Region: 'North' } }],
          }),
        })
      )
    );
  });

  it('accepts AI-suggested segments from a chat answer (C32)', async () => {
    flowJson.mockImplementation((path: string, init?: RequestInit) => {
      if (typeof path === 'string' && path.includes('segments-from-chat')) {
        const body = typeof init?.body === 'string' ? JSON.parse(init.body) : {};
        if (body.apply) {
          return Promise.resolve({
            updated_count: 2,
            segment_labels: ['Cohort'],
            participants: page,
          });
        }
        return Promise.resolve({
          suggestions: [
            { match: 'Priya', segments: { Cohort: 'A' } },
            { match: 'Jess', segments: { Cohort: 'B' } },
          ],
          preview_label: 'Preview · 2 suggested segment assignments',
        });
      }
      return Promise.resolve(page);
    });
    render(<ParticipantsSegmentsScreen projectId="proj-1" />);
    await screen.findByText('Priya');
    fireEvent.click(screen.getByRole('button', { name: 'Accept segments from chat' }));
    const panel = screen.getByLabelText('Accept segments from chat');
    fireEvent.change(screen.getByLabelText('Chat answer with segment suggestions'), {
      target: {
        value: 'Set Cohort to A for Priya; set Cohort to B for Jess.',
      },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Preview suggestions' }));
    await waitFor(() =>
      expect(flowJson).toHaveBeenCalledWith(
        '/api/projects/proj-1/interview-participants/segments-from-chat',
        expect.objectContaining({
          method: 'POST',
          body: expect.stringContaining('"apply":false'),
        })
      )
    );
    expect(await screen.findByText(/Cohort: A/)).toBeInTheDocument();
    expect(panel).toHaveTextContent('Cohort: B');
    fireEvent.click(screen.getByRole('button', { name: /Apply 2 suggestions/i }));
    await waitFor(() =>
      expect(flowJson).toHaveBeenCalledWith(
        '/api/projects/proj-1/interview-participants/segments-from-chat',
        expect.objectContaining({
          method: 'POST',
          body: expect.stringContaining('"apply":true'),
        })
      )
    );
  });
});
