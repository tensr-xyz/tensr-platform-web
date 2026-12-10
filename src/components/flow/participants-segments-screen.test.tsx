/**
 * TEN-301 C31: Participants and segments (J3) — confirm, merge, fix names preview.
 * Drives the screen named by the criterion check line.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  ParticipantsSegmentsScreen,
  participantRoleLabel,
  participantStatusLabel,
  selectedChangeCount,
} from './participants-segments-screen';

const flowJson = jest.fn();

jest.mock('@/lib/flow-api', () => ({
  flowJson: (...args: unknown[]) => flowJson(...args),
}));

const page = {
  summary: '5 speakers · 3 files · only confirmed speakers are analysed',
  speaker_count: 5,
  file_count: 3,
  duplicate_merge_count: 2,
  participants: [
    {
      person_id: 'p1',
      name: 'Priya',
      role: 'participant',
      role_label: 'Participant',
      confirmed: true,
      confirmation_status: 'Confirmed',
      files_label: 'P07',
      segment_chips: ['Age: 18–34'],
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
});

describe('ParticipantsSegmentsScreen', () => {
  beforeEach(() => {
    flowJson.mockReset();
    flowJson.mockResolvedValue(page);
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
      .mockResolvedValueOnce({ applied_count: 2 })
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
      box => (box as HTMLInputElement).checked && box.closest('.participants-fix-panel')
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
});
