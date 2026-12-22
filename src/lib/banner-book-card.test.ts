import { bannerBookCardView } from './banner-book-card';

describe('bannerBookCardView', () => {
  it('does not claim 0 tables or enable Download before overview tables load', () => {
    expect(bannerBookCardView({ tablesLoaded: false, savedTotal: 0 })).toEqual({
      countLabel: 'Counting tables',
      downloadReady: false,
    });
  });

  it('shows the loaded membership count and enables Download when tables exist', () => {
    expect(bannerBookCardView({ tablesLoaded: true, savedTotal: 7 })).toEqual({
      countLabel: '7 tables',
      downloadReady: true,
    });
    expect(bannerBookCardView({ tablesLoaded: true, savedTotal: 1 })).toEqual({
      countLabel: '1 table',
      downloadReady: true,
    });
  });

  it('keeps Download off when the loaded book is empty', () => {
    expect(bannerBookCardView({ tablesLoaded: true, savedTotal: 0 })).toEqual({
      countLabel: '0 tables',
      downloadReady: false,
    });
  });
});
