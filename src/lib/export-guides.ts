/**
 * Steps for getting a file out of a survey tool Tensr cannot pull from directly (Paper TEN-159).
 * Customer wording only: no ids or codes. Menu names differ by plan, so every guide says so.
 */
export type ExportGuide = {
  id: string;
  label: string;
  /** Short line shown under the tile name, e.g. the best format to ask for. */
  best: string;
  steps: string[];
};

const KEEP_LABELS =
  'Choose SPSS (.sav) if it is offered, so question and answer labels come with the data. Excel or CSV also work.';
const ADD_FILE = 'Add the downloaded file with Drop a file or browse.';

export const EXPORT_GUIDES: ExportGuide[] = [
  {
    id: 'questionpro',
    label: 'QuestionPro',
    best: 'SPSS (.sav)',
    steps: ['Open the survey and go to Analytics, then Download.', KEEP_LABELS, ADD_FILE],
  },
  {
    id: 'google_forms',
    label: 'Google Forms',
    best: 'CSV or Excel',
    steps: [
      'Open the form and go to Responses.',
      'Use the three dots and choose Download responses (.csv), or link the form to Google Sheets and download that sheet as Excel (.xlsx).',
      'Each column is headed by the question text. Google Forms does not keep answer codes, so answers come across as the text people picked.',
      ADD_FILE,
    ],
  },
  {
    id: 'alida',
    label: 'Alida Sparq',
    best: 'SPSS (.sav)',
    steps: [
      'Open the project in Sparq and go to its results or data area.',
      `Choose Export. ${KEEP_LABELS}`,
      ADD_FILE,
    ],
  },
  {
    id: 'unicom',
    label: 'UNICOM Intelligence',
    best: 'SPSS (.sav)',
    steps: [
      'Export the survey data from your UNICOM project as an SPSS (.sav) file. The file carries the question text and answer labels.',
      'If you can only export a flat file, export the data as Excel or CSV and keep the questionnaire handy to explain the codes.',
      ADD_FILE,
    ],
  },
  {
    id: 'dynata',
    label: 'Dynata',
    best: 'The detailed data set',
    steps: [
      'Download the detailed data set Dynata delivered for the project. SPSS (.sav) keeps the labels.',
      'If it came as CSV or Excel with a separate data map, upload the data file and tell the assistant what the codes mean.',
      ADD_FILE,
    ],
  },
];

const BY_ID = new Map(EXPORT_GUIDES.map(guide => [guide.id, guide]));

export function exportGuideFor(id: string): ExportGuide | null {
  return BY_ID.get(id) || null;
}

/** One closing line every guide shares. */
export const EXPORT_GUIDE_FOOTER =
  'Menu names can differ by plan. Want this one pulled in automatically? Request a connector.';
