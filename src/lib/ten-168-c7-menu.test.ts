import {
  buildBodyFromForm,
  defaultFormFieldsFromSchema,
  type AnalysisFormState,
} from '@/lib/analysis-definitions';
import { excelDownloadFromResult } from '@/lib/excel-download';
import { analysisRequiredFieldsSatisfied } from '@/lib/analysis-setup-validation';
import type { SchemaColumn } from '@/lib/analysis-report-types';

/** Coffee typing dialog: segment column plus Brew & Co ratings the DiscriminantForm collects. */
const SCHEMA: SchemaColumn[] = [
  { name: 'segments', type: 'categorical', missing_count: 0, label: 'Satisfaction segments (3)' },
  { name: 'sat_brewco', type: 'numeric', missing_count: 0, label: 'Satisfaction with Brew & Co' },
  { name: 'trust_brewco', type: 'numeric', missing_count: 0, label: 'Trust in Brew & Co' },
  { name: 'usage_brewco', type: 'numeric', missing_count: 0, label: 'Usage of Brew & Co' },
];

function typingForm(overrides: Partial<AnalysisFormState> = {}): AnalysisFormState {
  return {
    analysis: 'segment_typing',
    ...defaultFormFieldsFromSchema(SCHEMA),
    groupCol: 'segments',
    // The Segment Typing dialog reuses DiscriminantForm, which writes selectedCols.
    selectedCols: ['sat_brewco', 'trust_brewco', 'usage_brewco'],
    independentCols: [],
    ...overrides,
  } as AnalysisFormState;
}

describe('TEN-168 C7 segment typing menu path', () => {
  it('runs from the questions the typing dialog actually collects', () => {
    const form = typingForm();
    expect(analysisRequiredFieldsSatisfied('segment_typing', form, SCHEMA)).toBe(true);
    expect(buildBodyFromForm(form)).toMatchObject({
      group_column: 'segments',
      candidates: ['sat_brewco', 'trust_brewco', 'usage_brewco'],
    });
  });

  it('downloads the Excel screener the typing run attached', () => {
    const found = excelDownloadFromResult({
      test: 'segment_typing',
      excel_filename: 'segment_typing_screener.xlsx',
      excel_screener_base64: 'UEsDBBQAAAAI',
    });
    expect(found).toEqual({
      filename: 'segment_typing_screener.xlsx',
      mediaType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      excelBase64: 'UEsDBBQAAAAI',
    });
  });
});
