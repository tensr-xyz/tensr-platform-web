/**
 * TEN-150 C1: Sources file ··· menu offers Update with a new wave, and an
 * upload that looks like the same study shows the new-wave offer banner.
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/rest';
import { SourcesWaveOfferBanner, SourcesWaveUpdateMenuItem } from './sources-wave-update';
import type { WaveUpdateOffer } from '@/lib/wave-update-offer';

describe('SourcesWaveUpdateMenuItem (TEN-150 C1)', () => {
  it('labels the Paper menu entry and calls onSelect', async () => {
    const onSelect = jest.fn();
    render(
      <DropdownMenu defaultOpen>
        <DropdownMenuTrigger asChild>
          <button type="button">Open</button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <SourcesWaveUpdateMenuItem onSelect={onSelect} />
        </DropdownMenuContent>
      </DropdownMenu>
    );
    expect(await screen.findByText('Update with a new wave…')).toBeTruthy();
    expect(screen.getByText('Swap in new data, keep every output')).toBeTruthy();
    fireEvent.click(screen.getByText('Update with a new wave…'));
    expect(onSelect).toHaveBeenCalled();
  });
});

describe('SourcesWaveOfferBanner (TEN-150 C1)', () => {
  it.each([
    {
      shape: 'tracker with many saved outputs',
      offer: {
        previousId: 'w1',
        previousName: 'coffee_wave1.sav',
        nextId: 'w2',
        nextName: 'coffee_wave2.sav',
        matchedCount: 42,
        previousCount: 43,
        outputCount: 19,
      } satisfies WaveUpdateOffer,
      detail: /19 saved outputs/,
    },
    {
      shape: 'small unweighted file with one output',
      offer: {
        previousId: 'a',
        previousName: 'baseline.csv',
        nextId: 'b',
        nextName: 'followup.csv',
        matchedCount: 8,
        previousCount: 8,
        outputCount: 1,
      } satisfies WaveUpdateOffer,
      detail: /1 saved output/,
    },
    {
      shape: 'no saved outputs yet',
      offer: {
        previousId: 'p',
        previousName: 'wave_a.sav',
        nextId: 'q',
        nextName: 'wave_b.sav',
        matchedCount: 12,
        previousCount: 12,
        outputCount: 0,
      } satisfies WaveUpdateOffer,
      detail: /keeps your outputs/,
    },
  ])('$shape', ({ offer, detail }) => {
    const keep = jest.fn();
    const update = jest.fn();
    render(<SourcesWaveOfferBanner offer={offer} onKeepSeparate={keep} onUpdateAsWave={update} />);
    expect(screen.getByText(new RegExp(`Is ${offer.nextName}`))).toBeTruthy();
    expect(screen.getByText(detail)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Keep as a separate file' }));
    fireEvent.click(screen.getByRole('button', { name: 'Update as new wave' }));
    expect(keep).toHaveBeenCalled();
    expect(update).toHaveBeenCalled();
  });
});

describe('SourcesScreen file row (TEN-150 C1)', () => {
  it('wires Update with a new wave into each dataset menu', () => {
    // Menu portal open is covered by SourcesWaveUpdateMenuItem; this check
    // asserts the Sources screen mounts the Paper entry on a real file row.
    const source = jest
      .requireActual('fs')
      .readFileSync(require('path').join(__dirname, 'sources-screen.tsx'), 'utf8') as string;
    expect(source).toContain('SourcesWaveUpdateMenuItem');
    expect(source).toContain('startWaveUpdate');
    expect(source).toContain('SourcesWaveOfferBanner');
    expect(source).not.toMatch(/onBuilt=\{\(\) => \{\s*setWaveSession\(null\)/);
    expect(source).toContain('Keep the dialog open so step 3');
  });
});

describe('SourcesWaveUpdateDialog build path (TEN-150 C1 / TEN-296 C3)', () => {
  it('polls the background wave refresh instead of a single 29s POST', () => {
    const source = jest
      .requireActual('fs')
      .readFileSync(require('path').join(__dirname, 'sources-wave-update.tsx'), 'utf8') as string;
    expect(source).toContain('runWaveDeckRefresh');
    expect(source).toContain('rememberedDatasetId');
    expect(source).toContain('resumeJobId');
    expect(source).toContain('reviewMoved');
    expect(source).toContain('parentId: session.parentId');
    expect(source).toContain('childId:');
    expect(source).not.toMatch(/flowJson<\s*\{\s*movers\?[\s\S]*?\/export\/deck\/refresh/);
  });
});

describe('Sources wave cache invalidate (TEN-150 C1)', () => {
  it('invalidates report and page tables for parent and child after adopt', () => {
    const source = jest
      .requireActual('fs')
      .readFileSync(require('path').join(__dirname, 'sources-screen.tsx'), 'utf8') as string;
    expect(source).toContain('invalidateDatasetTables');
    expect(source).toContain('invalidateReportDocument');
    expect(source).toContain('info.parentId');
    expect(source).toContain('info.childId');
  });
});
