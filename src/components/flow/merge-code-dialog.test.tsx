import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MergeCodeDialog } from './merge-code-dialog';

const flowJson = jest.fn();

jest.mock('@/lib/flow-api', () => ({
  flowJson: (...args: unknown[]) => flowJson(...args),
}));

const preview = {
  source: {
    label: 'Moving house',
    eyebrow: 'Suggested code · 5 people · 9 passages',
    person_count: 5,
    passage_count: 9,
  },
  targets: [
    {
      id: 'life',
      label: 'Life change (move, baby, new job)',
      counts_label: '14 survey · 2 interviews',
    },
    {
      id: 'hassle',
      label: 'Switching hassle',
      counts_label: '88 · 5',
    },
  ],
  effect: {
    headline: 'What changes',
    summary:
      '9 passages get “Life change (move, baby, new job)”. Its count goes from 2 to 6 people. Nothing else is recoded.',
    survey_line: "Survey open ends aren't touched unless you back-code.",
    passages_to_reassign: 9,
    into_person_count_before: 2,
    into_person_count_after: 6,
  },
  search_placeholder: 'Search codes in Q22 frame v3',
  next_frame_version: 4,
};

describe('MergeCodeDialog (K2 / TEN-303 C98)', () => {
  beforeEach(() => {
    flowJson.mockReset();
  });

  it('loads preview and merges into the selected target', async () => {
    flowJson.mockImplementation(async (path: string) => {
      if (String(path).endsWith('/codes/merge')) {
        return {
          into: 'Life change (move, baby, new job)',
          frame_version: 4,
          passages_reassigned: 9,
          into_person_count: 6,
        };
      }
      return preview;
    });

    const onMerged = jest.fn();
    render(
      <MergeCodeDialog
        open
        onOpenChange={() => undefined}
        projectId="proj-1"
        sourceCode="Moving house"
        preferredInto="Life change (move, baby, new job)"
        datasetId="ds-1"
        codeColumn="why_codes"
        onMerged={onMerged}
      />
    );

    await waitFor(() => {
      expect(screen.getByText(/9 passages get/)).toBeInTheDocument();
    });
    expect(screen.getByText(/Suggested code/)).toBeInTheDocument();
    expect(screen.getByText('What changes')).toBeInTheDocument();

    const target = screen.getByRole('option', { name: /Life change/ });
    expect(target.getAttribute('data-selected')).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: /Merge · makes frame v4/ }));
    await waitFor(() => {
      expect(onMerged).toHaveBeenCalledWith({
        into: 'Life change (move, baby, new job)',
        frame_version: 4,
      });
    });
    expect(flowJson).toHaveBeenCalledWith(
      '/api/projects/proj-1/codes/merge',
      expect.objectContaining({ method: 'POST' })
    );
  });

  it('pointer click on another target updates the selection label', async () => {
    flowJson.mockImplementation(async (path: string, init?: { body?: string }) => {
      if (String(path).endsWith('/codes/merge/preview')) {
        const body = JSON.parse(String(init?.body || '{}')) as { into_code?: string };
        const into = body.into_code || 'Life change (move, baby, new job)';
        return {
          ...preview,
          into,
          effect: {
            ...preview.effect,
            summary: `9 passages get “${into}”.`,
          },
        };
      }
      return {};
    });

    render(
      <MergeCodeDialog
        open
        onOpenChange={() => undefined}
        projectId="proj-1"
        sourceCode="Moving house"
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Switching hassle')).toBeInTheDocument();
    });
    const hassle = screen.getByRole('option', { name: /Switching hassle/ });
    fireEvent.pointerDown(hassle);
    fireEvent.click(hassle);
    await waitFor(() => {
      expect(
        screen.getByRole('option', { name: /Switching hassle/ }).getAttribute('data-selected')
      ).toBe('true');
    });
  });

  it('toggles back-code Off/On and posts that flag on merge', async () => {
    flowJson.mockImplementation(async (path: string, init?: { body?: string }) => {
      if (String(path).endsWith('/codes/merge')) {
        return { into: 'Life change (move, baby, new job)', frame_version: 4 };
      }
      const body = JSON.parse(String(init?.body || '{}')) as {
        into_code?: string;
        back_code_survey?: boolean;
      };
      return {
        ...preview,
        into: body.into_code || preview.targets[0].label,
        back_code_survey: Boolean(body.back_code_survey),
        effect: {
          ...preview.effect,
          survey_line: body.back_code_survey
            ? 'Survey open ends will be back-coded to match.'
            : preview.effect.survey_line,
        },
      };
    });

    render(
      <MergeCodeDialog
        open
        onOpenChange={() => undefined}
        projectId="proj-1"
        sourceCode="Moving house"
        preferredInto="Life change (move, baby, new job)"
        datasetId="ds-1"
        codeColumn="why_codes"
      />
    );

    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Also back-code survey open ends' })
      ).toHaveAttribute('aria-pressed', 'false')
    );
    fireEvent.click(screen.getByRole('button', { name: 'Also back-code survey open ends' }));
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Also back-code survey open ends' })
      ).toHaveAttribute('aria-pressed', 'true')
    );
    expect(screen.getByText('On')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Merge · makes frame v4/ }));
    await waitFor(() => {
      const mergeCall = flowJson.mock.calls.find(
        call => typeof call[0] === 'string' && call[0].endsWith('/codes/merge')
      );
      expect(mergeCall).toBeTruthy();
      const body = JSON.parse(String((mergeCall?.[1] as { body?: string })?.body || '{}'));
      expect(body.back_code_survey).toBe(true);
    });
  });
});
