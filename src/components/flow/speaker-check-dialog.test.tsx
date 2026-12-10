/**
 * TEN-301 C3: Speaker check (I4) — rename in place, set roles, save.
 * Drives the dialog named by the criterion check line.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  SpeakerCheckDialog,
  speakerCheckFooter,
  speakerFlagLabel,
  talkShareLabel,
  unnamedVoiceCount,
} from './speaker-check-dialog';

const flowFetch = jest.fn();

jest.mock('@/lib/flow-api', () => ({
  flowFetch: (...args: unknown[]) => flowFetch(...args),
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
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  ),
}));

const groupInterview = {
  id: 'iv-group',
  filename: 'group_panel.txt',
  speakers_found: 'Moderator + 3',
  status: 'check_speakers',
  speakers: [
    {
      id: 'v1',
      name: 'Moderator',
      role: 'interviewer',
      sample_line: 'Welcome everyone.',
      talk_share: 0.25,
    },
    {
      id: 'v2',
      name: 'Pat Quinn',
      role: 'participant',
      sample_line: 'First thought.',
      talk_share: 0.2,
    },
    {
      id: 'v3',
      name: 'Speaker 4',
      role: 'participant',
      flag: 'unnamed',
      sample_line: 'Can I jump in.',
      talk_share: 0.3,
    },
    {
      id: 'v4',
      name: 'Robin Hale',
      role: 'participant',
      sample_line: 'Agreed.',
      talk_share: 0.25,
    },
  ],
};

describe('SpeakerCheckDialog helpers (TEN-301 C3)', () => {
  it.each([
    [{ name: 'Speaker 4', flag: 'unnamed' }, 'Speaker 4 unnamed'],
    [{ name: 'Unknown', flag: 'ambiguous' }, 'Unknown unnamed'],
    [{ name: 'Pat Quinn', role: 'participant' }, null],
  ])('flag label for %j → %s', (speaker, label) => {
    expect(speakerFlagLabel(speaker)).toBe(label);
  });

  it.each([
    [0.15, '15%'],
    [0.224, '22%'],
    [undefined, '—'],
  ])('talk share %s → %s', (share, label) => {
    expect(talkShareLabel(share as number | undefined)).toBe(label);
  });

  it('counts unnamed voices and builds the footer', () => {
    expect(unnamedVoiceCount(groupInterview.speakers)).toBe(1);
    expect(speakerCheckFooter(groupInterview.speakers)).toBe('1 voice unnamed');
    expect(
      speakerCheckFooter([
        { id: 'a', name: 'A', role: 'participant' },
        { id: 'b', name: 'B', role: 'participant' },
      ])
    ).toBe('2 voices ready');
  });
});

describe('SpeakerCheckDialog (TEN-301 C3 I4)', () => {
  beforeEach(() => {
    flowFetch.mockReset();
  });

  it('shows flagged voice, sample line, and lets the user rename in place', async () => {
    render(
      <SpeakerCheckDialog
        projectId="proj-1"
        interview={groupInterview}
        open
        onOpenChange={() => undefined}
      />
    );

    expect(screen.getByText("Check who's speaking")).toBeInTheDocument();
    expect(screen.getByText('1 voice unnamed')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Speaker 4')).toBeInTheDocument();
    expect(screen.getByText(/Can I jump in/)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Name for Speaker 4'), {
      target: { value: 'Blair Quinn' },
    });
    expect(screen.getByDisplayValue('Blair Quinn')).toBeInTheDocument();
  });

  it('saves renamed speakers with role via PATCH', async () => {
    const onSaved = jest.fn();
    flowFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        interview: {
          ...groupInterview,
          status: 'ready',
          status_label: 'Ready',
          speakers: groupInterview.speakers.map(s =>
            s.id === 'v3' ? { ...s, name: 'Blair Quinn', flag: undefined } : s
          ),
        },
      }),
    });

    render(
      <SpeakerCheckDialog
        projectId="proj-1"
        interview={groupInterview}
        open
        onOpenChange={() => undefined}
        onSaved={onSaved}
      />
    );

    fireEvent.change(screen.getByLabelText('Name for Speaker 4'), {
      target: { value: 'Blair Quinn' },
    });
    fireEvent.change(screen.getByLabelText('Role for Speaker 4'), {
      target: { value: 'participant' },
    });
    fireEvent.change(screen.getByLabelText('Role for Moderator'), {
      target: { value: 'interviewer' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save speakers' }));

    await waitFor(() => expect(flowFetch).toHaveBeenCalled());
    expect(flowFetch).toHaveBeenCalledWith(
      '/api/projects/proj-1/interviews/iv-group/speakers',
      expect.objectContaining({ method: 'PATCH' })
    );
    const body = JSON.parse(String(flowFetch.mock.calls[0]?.[1]?.body));
    expect(body.speakers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'v3', name: 'Blair Quinn', role: 'participant' }),
        expect.objectContaining({ id: 'v1', role: 'interviewer' }),
      ])
    );
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
  });

  it('can set translator role on a voice', async () => {
    flowFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ interview: { ...groupInterview, status: 'ready' } }),
    });
    render(
      <SpeakerCheckDialog
        projectId="proj-1"
        interview={groupInterview}
        open
        onOpenChange={() => undefined}
      />
    );
    fireEvent.change(screen.getByLabelText('Role for Robin Hale'), {
      target: { value: 'translator' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save speakers' }));
    await waitFor(() => expect(flowFetch).toHaveBeenCalled());
    const body = JSON.parse(String(flowFetch.mock.calls[0]?.[1]?.body));
    expect(body.speakers.find((s: { id: string }) => s.id === 'v4').role).toBe('translator');
  });

  it('keeps the role list layer above the dialog overlay', () => {
    // ChoiceSelect portals at z-[250]; this dialog sits at z-[200] (TEN-251 escape).
    const fs = require('fs') as typeof import('fs');
    const path = require('path') as typeof import('path');
    const selectSource = fs.readFileSync(
      path.join(__dirname, '../../components/ui/select.tsx'),
      'utf8'
    );
    const dialogSource = fs.readFileSync(
      path.join(__dirname, './speaker-check-dialog.tsx'),
      'utf8'
    );
    expect(selectSource).toContain("const PORTAL_LAYER = 'z-[250]'");
    expect(dialogSource).toContain('z-[200]');
    expect(dialogSource).toContain('overlayClassName="z-[200]"');
  });
});
