import type { MergeReport } from '@/lib/dataset-data-ops';

/**
 * True when a repeated ID would repeat rows in the result. A left join keeps one row per row of
 * the first file unless the second file repeats an ID; repeats only in the first file stay
 * many-to-one. With no join type given, a repeat on either side counts.
 */
export function duplicateKeysMultiplyRows(report: MergeReport): boolean {
  const left = report.duplicate_key_count_left ?? 0;
  const right = report.duplicate_key_count_right ?? 0;
  switch (report.how) {
    case 'left':
    case 'inner':
      return right > 0;
    case 'right':
      return left > 0;
    default:
      return left > 0 || right > 0;
  }
}

export function mergeUnmatchedReportLines(report: MergeReport, keyed: boolean): string[] {
  const lines = [`${report.row_count ?? 0} rows in the result.`];
  if (report.rows_already_in_file) {
    lines.unshift('These rows are already in this file');
  }
  if (keyed) {
    const leftKeys = report.unmatched_left_keys || [];
    const rightKeys = report.unmatched_right_keys || [];
    lines.push(
      `Unmatched on this file: ${report.unmatched_left_count ?? 0}${
        leftKeys.length ? ` (${leftKeys.join(', ')})` : ''
      }`
    );
    lines.push(
      `Unmatched on the other file: ${report.unmatched_right_count ?? 0}${
        rightKeys.length ? ` (${rightKeys.join(', ')})` : ''
      }`
    );
    const leftDups = report.duplicate_key_count_left ?? 0;
    const rightDups = report.duplicate_key_count_right ?? 0;
    if (leftDups || rightDups) {
      lines.push(`Duplicate keys on this file: ${leftDups}`);
      lines.push(`Duplicate keys on the other file: ${rightDups}`);
      lines.push(
        duplicateKeysMultiplyRows(report)
          ? 'Duplicate keys multiply rows.'
          : 'Repeated IDs are only in this file, so no rows are added.'
      );
    }
  }
  if ((report.columns_only_left || []).length > 0) {
    lines.push(`Only on this file: ${report.columns_only_left!.join(', ')}`);
  }
  if ((report.columns_only_right || []).length > 0) {
    lines.push(`Only on the other file: ${report.columns_only_right!.join(', ')}`);
  }
  for (const pair of report.key_map || []) {
    if (pair.left !== pair.right) lines.push(`Key ${pair.left} matched ${pair.right}.`);
  }
  if (report.source_wave_column) {
    lines.push(`Added ${report.source_wave_column} so each row keeps its source file.`);
  }
  for (const dup of report.duplicate_ids || []) {
    lines.push(`Duplicate ${dup.column} across waves: ${dup.count} (${dup.ids.join(', ')}).`);
  }
  for (const note of report.type_coercions || []) {
    lines.push(`${note.column}: ${note.detail}`);
  }
  for (const clash of report.label_conflicts || []) {
    if (
      clash.kind === 'same_code_different_label' &&
      clash.code != null &&
      clash.left_label != null &&
      clash.right_label != null
    ) {
      lines.push(
        `${clash.column} code ${clash.code} is "${clash.left_label}" here and "${clash.right_label}" in another file.`
      );
    } else if (clash.kind === 'code_missing' && clash.code != null) {
      lines.push(
        `${clash.column} code ${clash.code} is in one file's labels and missing from another.`
      );
    } else if (
      clash.kind === 'same_label_different_code' &&
      clash.label != null &&
      clash.left_code != null &&
      clash.right_code != null
    ) {
      lines.push(
        `${clash.column} label "${clash.label}" is code ${clash.left_code} here and code ${clash.right_code} in another file.`
      );
    }
  }
  return lines;
}
