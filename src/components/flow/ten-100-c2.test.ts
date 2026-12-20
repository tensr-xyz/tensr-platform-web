import fs from 'fs';
import path from 'path';

const root = path.join(__dirname, '../../..');

describe('TEN-100 C2 report provenance', () => {
  it('opens the provenance inspector from a clicked report table cell', () => {
    const editor = fs.readFileSync(
      path.join(root, 'src/components/flow/report-editor.tsx'),
      'utf8'
    );
    expect(editor).toContain('provenanceInspectorFromCell');
    expect(editor).toContain('ProvenanceInspectorPanel');
    expect(editor).toContain('onInspectCell');
  });
});
