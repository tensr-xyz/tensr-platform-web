import {
  acceptsSurveyQuestion,
  acceptsTableColumn,
  acceptsWaveColumn,
  acceptsWeightColumn,
  columnKind,
} from '@/lib/column-kind';
import { wavePickerColumns } from '@/lib/flow-columns';

describe('column type from the API record', () => {
  it('reads the stamped column kind', () => {
    expect(columnKind({ column_kind: 'weight', name: 'region', label: 'Region' } as never)).toBe(
      'weight'
    );
    expect(columnKind({ column_kind: 'user_variable' })).toBe('user_variable');
    expect(columnKind({ column_kind: 'derived' })).toBe('derived');
    expect(columnKind({ column_kind: 'id' })).toBe('id');
  });

  it('uses role and provenance when the record has no stamped kind', () => {
    expect(columnKind({ role: 'weight' })).toBe('weight');
    expect(columnKind({ producing_operation: 'rake' })).toBe('weight');
    expect(columnKind({ producing_operation: 'open_end_coding' })).toBe('derived');
    expect(columnKind({ producing_operation: 'create_variables' })).toBe('user_variable');
    expect(columnKind({ source_text_column: 'sat_reason', name: 'codes' })).toBe('derived');
  });

  it('treats an imported column Tensr did not create as a raw question', () => {
    expect(columnKind({ name: 'wgt', role: null })).toBe('raw_question');
    expect(columnKind({ name: 'resp_id' })).toBe('raw_question');
  });

  it('keeps user-made variables in tables and raw questions on the survey card', () => {
    expect(acceptsTableColumn({ column_kind: 'raw_question' })).toBe(true);
    expect(acceptsTableColumn({ column_kind: 'user_variable' })).toBe(true);
    expect(acceptsTableColumn({ column_kind: 'derived' })).toBe(false);
    expect(acceptsTableColumn({ column_kind: 'weight' })).toBe(false);
    expect(acceptsWeightColumn({ column_kind: 'weight' })).toBe(true);
    expect(acceptsWeightColumn({ column_kind: 'raw_question' })).toBe(false);
    expect(acceptsSurveyQuestion({ column_kind: 'raw_question' })).toBe(true);
    expect(acceptsSurveyQuestion({ column_kind: 'user_variable' })).toBe(false);
  });

  it('picks wave columns from the user mark, not the name or label', () => {
    expect(acceptsWaveColumn({ treat_as_wave: true })).toBe(true);
    expect(acceptsWaveColumn({ treat_as_wave: false })).toBe(false);
    const columns = [
      { name: 'wave', label: 'Wave', treat_as_wave: false },
      { name: 'period_flag', label: 'Period', treat_as_wave: true },
    ];
    expect(wavePickerColumns(columns).map(column => column.name)).toEqual(['period_flag']);
  });
});
