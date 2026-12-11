import { fireEvent, render, screen } from '@testing-library/react';
import { UploadLimitCard, UploadProgressCard } from '@/components/flow/upload-progress-card';

const MB = 1024 * 1024;

describe('UploadProgressCard', () => {
  it.each([
    ['wave.sav', 700 * MB, 47, /^(49)%$/],
    ['a.csv', 8 * MB, 26, /^25%$/],
    ['b.zsav', 1500 * MB, 90, /^100%$/],
  ])('shows the percent for %s', (name, size, pct, percent) => {
    render(<UploadProgressCard fileName={name} mark="SAV" size={size} pct={pct} />);
    expect(screen.getByText(name)).toBeTruthy();
    expect(screen.getByText(percent)).toBeTruthy();
    expect(screen.getByRole('progressbar')).toBeTruthy();
  });

  it('says it is carrying on after a drop', () => {
    render(
      <UploadProgressCard
        fileName="w.sav"
        mark="SAV"
        size={900 * MB}
        pct={50}
        resumedFraction={0.4}
      />
    );
    expect(screen.getByText(/Carrying on from where it stopped/)).toBeTruthy();
  });

  it('says Preparing once everything is sent', () => {
    render(<UploadProgressCard fileName="w.sav" mark="SAV" size={900 * MB} pct={94} />);
    expect(screen.getByText('Preparing…')).toBeTruthy();
  });

  it.each([
    ['panel.zsav', 43 * MB],
    ['wave.csv', 12 * MB],
    ['big.sav', 200 * MB],
  ])('shows Retry when %s is stalled', (name, size) => {
    const onRetry = jest.fn();
    render(
      <UploadProgressCard
        fileName={name}
        mark="SAV"
        size={size}
        pct={18}
        stalled
        onRetry={onRetry}
      />
    );
    expect(screen.getByText('Connection lost, retrying…')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalled();
  });
});

describe('UploadLimitCard', () => {
  it('offers Upgrade and Dismiss when the plan can be raised', () => {
    const onDismiss = jest.fn();
    render(
      <UploadLimitCard
        fileName="big.sav"
        mark="SAV"
        message="This file is 1.4 GB. The free plan allows files up to 100 MB. [Upgrade](/settings/billing)"
        onDismiss={onDismiss}
      />
    );
    expect(screen.getByText('big.sav is too big for the free plan')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Upgrade' }).getAttribute('href')).toBe(
      '/settings/billing'
    );
    expect(screen.queryByText(/\]\(/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(onDismiss).toHaveBeenCalled();
  });

  it('offers only Dismiss on a plan already at the top', () => {
    render(
      <UploadLimitCard
        fileName="huge.csv"
        mark="CSV"
        message="This file is 2.4 GB. Your plan allows files up to 2 GB."
        onDismiss={() => {}}
      />
    );
    expect(screen.getByText('huge.csv is too big for your plan')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Upgrade' })).toBeNull();
  });
});
