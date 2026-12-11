import {
  describeUploadProgress,
  formatBytes,
  limitTitle,
  sentFraction,
  splitLimitMessage,
} from '@/lib/upload-progress';

const MB = 1024 * 1024;
const GB = 1024 * MB;

describe('formatBytes', () => {
  it.each([
    [0, '0 MB'],
    [3 * MB, '3 MB'],
    [2.5 * MB, '2.5 MB'],
    [100 * MB, '100 MB'],
    [1.4 * GB, '1.4 GB'],
    [2 * GB, '2 GB'],
  ])('%d bytes reads as %s', (bytes, text) => {
    expect(formatBytes(bytes)).toBe(text);
  });
});

describe('describeUploadProgress', () => {
  it.each([
    [700 * MB, 5, 0],
    [700 * MB, 47, 49],
    [1.2 * GB, 90, 100],
    [8 * MB, 26, 25],
  ])('size %d at %d reports %d percent sent', (size, pct, percent) => {
    const view = describeUploadProgress({ size, pct });
    expect(view.phase).toBe('sending');
    expect(view.percent).toBe(percent);
    expect(view.bar).toBe(percent);
  });

  it('shows how much of the file is in storage', () => {
    const view = describeUploadProgress({ size: 1200 * MB, pct: 5 + Math.round(0.5 * 85) });
    expect(view.sizeLine).toMatch(/^\d+ MB of 1\.2 GB$/);
  });

  it('only explains the dropped-connection route for files sent in parts', () => {
    expect(describeUploadProgress({ size: 700 * MB, pct: 20 }).note).toMatch(
      /choose the same file again/
    );
    expect(describeUploadProgress({ size: 43 * MB, pct: 20 }).note).toMatch(
      /choose the same file again/
    );
    expect(describeUploadProgress({ size: 8 * MB, pct: 20 }).note).toMatch(/in parts/);
    expect(describeUploadProgress({ size: 6 * MB, pct: 20 }).note).not.toMatch(/same file again/);
  });

  it.each([
    [43 * MB, 18],
    [12 * MB, 40],
    [900 * MB, 55],
  ])('a stalled %d-byte upload says connection lost at pct %d', (size, pct) => {
    const view = describeUploadProgress({ size, pct, stalled: true });
    expect(view.phase).toBe('stalled');
    expect(view.note).toBe('Connection lost, retrying…');
    expect(view.percent).not.toBeNull();
  });

  it.each([
    [0.41, '41%'],
    [0.9, '90%'],
    [0.07, '7%'],
  ])('a resumed upload says %d of the file was already saved', (held, said) => {
    const view = describeUploadProgress({ size: 900 * MB, pct: 60, resumedFraction: held });
    expect(view.phase).toBe('resumed');
    expect(view.note).toContain(`${said} was already saved`);
  });

  it.each([
    [8 * MB, 92],
    [900 * MB, 95],
    [2 * GB, 120],
  ])(
    'once every byte is in (size %d, figure %d) the card says the file is being read',
    (size, pct) => {
      const view = describeUploadProgress({ size, pct });
      expect(view.phase).toBe('preparing');
      expect(view.percent).toBeNull();
      expect(view.bar).toBeLessThanOrEqual(99);
      expect(view.note).toMatch(/^Uploaded\. Tensr is reading/);
    }
  );

  it('warns a large file takes a few minutes to read, and a small one does not', () => {
    expect(describeUploadProgress({ size: 900 * MB, pct: 93 }).note).toMatch(/few minutes/);
    expect(describeUploadProgress({ size: 43 * MB, pct: 93 }).note).toMatch(/few minutes/);
    expect(describeUploadProgress({ size: 5 * MB, pct: 93 }).note).not.toMatch(/few minutes/);
  });

  it('never shows an unknown size as zero bytes', () => {
    expect(describeUploadProgress({ size: 0, pct: 40 }).sizeLine).toBe('');
  });
});

describe('sentFraction', () => {
  it('stays between 0 and 1 whatever figure arrives', () => {
    expect(sentFraction(-10)).toBe(0);
    expect(sentFraction(50)).toBeGreaterThan(0);
    expect(sentFraction(500)).toBe(1);
  });
});

describe('the limit card words', () => {
  const free =
    'This file is 300 MB. The free plan allows files up to 100 MB. Save SPSS data as .zsav, or zip the file, and upload that. Paid plans allow files up to 2 GB. [Upgrade](/settings/billing)';
  const paid =
    'This file is 2.4 GB. Your plan allows files up to 2 GB. Remove columns you do not need and upload it again.';
  const trial =
    'This file is 1.1 GB. Your trial allows files up to 100 MB. Save SPSS data as .zsav, or zip the file, and upload that. Paid plans allow files up to 2 GB. [Upgrade](/settings/billing)';

  it.each([
    [free, 'a.sav', 'a.sav is too big for the free plan'],
    [paid, 'wide file.csv', 'wide file.csv is too big for your plan'],
    [trial, 'x.zsav', 'x.zsav is too big for your trial'],
    ['Too large.', 'y.sav', 'y.sav is too big for your plan'],
  ])('names the plan the limit came from', (message, name, title) => {
    expect(limitTitle(name, message)).toBe(title);
  });

  it('moves the upgrade link out of the sentence and keeps the rest', () => {
    const split = splitLimitMessage(free);
    expect(split.upgradeHref).toBe('/settings/billing');
    expect(split.text).not.toMatch(/Upgrade|\]\(/);
    expect(split.text).toMatch(/Paid plans allow files up to 2 GB\.$/);
  });

  it('offers no upgrade on a plan that is already at the top', () => {
    expect(splitLimitMessage(paid)).toEqual({ text: paid, upgradeHref: null });
  });
});
