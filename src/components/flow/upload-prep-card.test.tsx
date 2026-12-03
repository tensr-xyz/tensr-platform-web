import { fireEvent, render, screen } from '@testing-library/react';
import { UploadPrepCard } from '@/components/flow/upload-prep-card';
import { prepParts } from '@/components/flow/upload-prep';

describe('UploadPrepCard with nothing to suggest', () => {
  it.each([
    ['a.sav', { questions: 12, quality: { respondents: 3400 } }],
    ['wave_two.csv', { questions: 1, quality: { respondents: 20 } }],
    ['big.zsav', { quality: { respondents: 98000 } }],
    ['bare.sav', {}],
  ])('shows no apply footer for %s', (fileName, proposal) => {
    const onSkip = jest.fn();
    render(
      <UploadPrepCard proposal={proposal} fileName={fileName} onApply={jest.fn()} onSkip={onSkip} />
    );
    expect(screen.getByText(`${fileName} is in`, { exact: false })).toBeTruthy();
    expect(screen.queryByText(/Applying \d+ of \d+/)).toBeNull();
    expect(screen.queryByText(/Apply \d+ changes?/)).toBeNull();
    expect(screen.queryByText('Keep')).toBeNull();
    expect(screen.queryByText(/No NPS scale found/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(onSkip).toHaveBeenCalledTimes(1);
  });

  it('still shows the apply footer when something is suggested', () => {
    render(
      <UploadPrepCard
        proposal={{ weight_label: 'Design weight', quality: { respondents: 50 } }}
        fileName="w.sav"
        onApply={jest.fn()}
        onSkip={jest.fn()}
      />
    );
    expect(screen.getByText('Apply 1 change')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
  });
});

describe('label row wording', () => {
  it.each([
    [[{ column: 'a', from: 'A very long source label', to: 'Short' }], 'Shorten 1 label'],
    [
      [
        { column: 'a', from: 'A very long source label', to: 'Short' },
        { column: 'b', from: 'Age', to: 'Age of respondent' },
      ],
      'Tidy 2 labels',
    ],
    [[{ column: 'a', from: 'Q1 brand', to: 'Brand name' }], 'Tidy 1 label'],
    [
      [
        { column: 'a', from: 'A very long source label', to: 'Short' },
        { column: 'b', from: 'Another long source label', to: 'Other' },
        { column: 'c', from: 'One more long label', to: 'More' },
      ],
      'Shorten 3 labels',
    ],
  ])('names the change honestly: %j', (label_changes, title) => {
    const labels = prepParts({ label_changes }).find(part => part.id === 'labels');
    expect(labels?.title).toBe(title);
  });
});
