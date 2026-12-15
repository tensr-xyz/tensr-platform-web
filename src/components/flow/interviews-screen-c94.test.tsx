/**
 * @jest-environment jsdom
 *
 * TEN-307 C94: quality flags on the Interviews rail + ArrowUp/Down listbox.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { InterviewsScreen, qualityLabelsForInterview } from './interviews-screen';

const flowJson = jest.fn();
const flowFetch = jest.fn();

jest.mock('@/lib/flow-api', () => ({
  flowJson: (...args: unknown[]) => flowJson(...args),
  flowFetch: (...args: unknown[]) => flowFetch(...args),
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

describe('qualityLabelsForInterview', () => {
  it('maps known keys and passes through labels', () => {
    expect(qualityLabelsForInterview(['bot', 'survey_speeder'])).toEqual([
      'Likely bot or copy-pasted answers',
      'Speeder in the survey',
    ]);
    expect(qualityLabelsForInterview(['Speeder in the survey', 'bot'])).toEqual([
      'Speeder in the survey',
      'Likely bot or copy-pasted answers',
    ]);
  });
});

describe('InterviewsScreen C94 quality flags and keyboard', () => {
  beforeEach(() => {
    flowJson.mockReset();
    flowFetch.mockReset();
  });

  it('shows Speeder / Likely bot labels and moves selection with ArrowDown/Up', async () => {
    flowJson.mockImplementation(async (path: string) => {
      const url = String(path);
      if (url.endsWith('/interviews') || url.includes('/interviews?')) {
        return {
          interviews: [
            {
              id: 'iv-ok',
              filename: 'ok.txt',
              display_label: 'P01',
              passage_count: 2,
              passages_index: [],
              codes: [],
            },
            {
              id: 'iv-flagged',
              filename: 'flagged.txt',
              display_label: 'P02',
              passage_count: 3,
              passages_index: [],
              codes: [],
              quality_reasons: ['survey_speeder', 'bot'],
            },
          ],
          themes: [],
          count_label: '2 interviews',
          segment_values: {},
        };
      }
      if (url.includes('/passages')) {
        return { passages: [] };
      }
      return {};
    });

    render(<InterviewsScreen projectId="proj-c94" />);

    await waitFor(() => {
      expect(screen.getByText(/Speeder in the survey/)).toBeTruthy();
    });
    expect(screen.getByText(/Likely bot or copy-pasted answers/)).toBeTruthy();

    const listbox = screen.getByRole('listbox', { name: 'Interviews' });
    const railOptions = () =>
      Array.from(listbox.querySelectorAll('[role="option"]')) as HTMLElement[];
    expect(railOptions()).toHaveLength(2);
    expect(railOptions()[0].getAttribute('aria-selected')).toBe('true');

    fireEvent.keyDown(listbox, { key: 'ArrowDown' });
    await waitFor(() => {
      expect(railOptions()[1].getAttribute('aria-selected')).toBe('true');
    });

    fireEvent.keyDown(listbox, { key: 'ArrowUp' });
    await waitFor(() => {
      expect(railOptions()[0].getAttribute('aria-selected')).toBe('true');
    });
  });
});
