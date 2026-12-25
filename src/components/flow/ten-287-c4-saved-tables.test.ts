/**
 * TEN-287 C4: a failed saved-table load must not settle as zero tables.
 * QA 25 Dec: Overview said "Could not load saved tables", then Try again said
 * "0 saved tables" while T1–T21 exist.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const FLOW = readFileSync(join(__dirname, 'flow-app.tsx'), 'utf8');
const EDITOR = readFileSync(join(__dirname, 'report-editor.tsx'), 'utf8');

describe('Report saved tables after a failed load (TEN-287 C4)', () => {
  it('does not mark the table count settled when the overview fails', () => {
    const errorBlock = FLOW.slice(
      FLOW.indexOf('if (overviewQuery.isError)'),
      FLOW.indexOf('if (!overviewQuery.data)')
    );
    expect(errorBlock).toContain("setError('Could not load saved tables')");
    expect(errorBlock).toContain('setTablesSettled(false)');
    expect(errorBlock).not.toContain('setTablesSettled(true)');
  });

  it('keeps the count unsettled when opening the listed tables fails', () => {
    const catchAt = FLOW.indexOf(
      "err instanceof Error ? err.message : 'Could not load saved tables'"
    );
    const catchBlock = FLOW.slice(FLOW.lastIndexOf('.catch(err => {', catchAt), catchAt + 120);
    expect(catchBlock).toContain('setTablesSettled(false)');
    expect(catchBlock).not.toContain('setTablesSettled(true)');
  });

  it('does not tell Slides there are no saved tables when the list failed', () => {
    expect(EDITOR).toContain('savedTableListPlaceholder');
    expect(EDITOR).toContain('fileIds');
  });

  it('does not say Saved until the report document is stored', () => {
    const save = EDITOR.slice(
      EDITOR.indexOf('const sendLatest = () => {'),
      EDITOR.indexOf('flushSave.current = sendLatest')
    );
    expect(save).toContain('/report/document');
    expect(save).toContain("setSaveNote('Saved')");
    expect(save.indexOf('/report/document')).toBeLessThan(save.indexOf("setSaveNote('Saved')"));
    expect(save).not.toMatch(/sendOp\(op\);[\s\S]*setSaveNote\('Saved'\);[\s\S]*return;/);
  });
});
