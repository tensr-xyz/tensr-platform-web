import { chatLead } from '@/lib/chat-file-lead';

describe('chatLead (TEN-139 C4: chat uses the in-use version label)', () => {
  it.each([
    [
      {
        parent_dataset_id: 'root-1',
        original_filename: 'coffee_tracker_demo - weighted 7 Dec 19:47:45.sav',
        lineage_label: 'Raked to region, age_band 9 Dec 14:33',
        n_rows: 500,
        n_cols: 40,
      },
      /I've read Raked to region, age_band/,
    ],
    [
      {
        parent_dataset_id: 'root-2',
        original_filename: 'wave_old.csv',
        lineage_label: 'Coded comments 8 Dec 10:00',
        n_rows: 800,
      },
      /I've read Coded comments/,
    ],
    [
      {
        original_filename: 'fresh_upload.sav',
        n_rows: 200,
        n_cols: 12,
      },
      "I've read fresh_upload.sav: 200 rows, 12 variables.",
    ],
  ])('matches Sources labelling for working versions', (file, expected) => {
    const lead = chatLead(file);
    if (typeof expected === 'string') {
      expect(lead).toBe(expected);
    } else {
      expect(lead).toMatch(expected);
      expect(lead).not.toMatch(/weighted 7 Dec|wave_old/);
      expect(lead).toMatch(/\d+ rows/);
    }
  });
});
