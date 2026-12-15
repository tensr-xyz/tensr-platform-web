import {
  presentationIdFromInput,
  storeGoogleSlidesRecord,
  loadGoogleSlidesRecord,
} from '@/lib/google-slides';

describe('google-slides helpers (TEN-154 C12)', () => {
  it('reads a presentation id from a Slides URL or bare id', () => {
    expect(presentationIdFromInput('https://docs.google.com/presentation/d/abcXYZ12345/edit')).toBe(
      'abcXYZ12345'
    );
    expect(presentationIdFromInput('abcXYZ12345')).toBe('abcXYZ12345');
    expect(presentationIdFromInput('https://example.com/x')).toBe('');
  });

  it('stores and loads the Tensr record in sessionStorage', () => {
    storeGoogleSlidesRecord('pres-1', {
      dataset_id: 'ds',
      slides: [{ slide_key: 'page:a', title: 'Reach' }],
    });
    expect(loadGoogleSlidesRecord('pres-1')?.dataset_id).toBe('ds');
    expect(loadGoogleSlidesRecord('missing')).toBeNull();
  });
});
