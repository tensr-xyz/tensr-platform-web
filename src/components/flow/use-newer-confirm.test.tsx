/**
 * TEN-303 C8 QA: clicking Use newer must confirm before switching the project's
 * in-use dataset (fails if: Use newer switches with no confirm).
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { UseNewerConfirm } from './use-newer-confirm';

function ThemesUseNewerControl({
  newerId,
  onUseNewer,
}: {
  newerId: string;
  onUseNewer: (id: string) => void;
}) {
  const [confirmUseNewer, setConfirmUseNewer] = useState<string | null>(null);
  return (
    <div>
      <Button type="button" onClick={() => setConfirmUseNewer(newerId)}>
        Use newer
      </Button>
      {confirmUseNewer ? (
        <UseNewerConfirm
          newerId={confirmUseNewer}
          onCancel={() => setConfirmUseNewer(null)}
          onConfirm={nextId => {
            setConfirmUseNewer(null);
            onUseNewer(nextId);
          }}
        />
      ) : null}
    </div>
  );
}

describe('Use newer confirm (TEN-303 C8 QA / Themes)', () => {
  it.each([
    ['primary wording', 'ds-new-a'],
    ['another dataset id', 'coded-10-dec'],
    ['third version id', 'oe-themes-v3'],
  ])('%s asks before switching', (_name, newerId) => {
    const onUseNewer = jest.fn();
    render(<ThemesUseNewerControl newerId={newerId} onUseNewer={onUseNewer} />);

    fireEvent.click(screen.getByRole('button', { name: /Use newer/i }));
    expect(onUseNewer).not.toHaveBeenCalled();
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Cancel/i }));
    expect(onUseNewer).not.toHaveBeenCalled();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Use newer/i }));
    fireEvent.click(screen.getByRole('button', { name: /Switch to newer/i }));
    expect(onUseNewer).toHaveBeenCalledWith(newerId);
  });
});
