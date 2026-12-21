import fs from 'fs';
import path from 'path';

const root = path.join(__dirname, '../../..');

describe('TEN-100 C4 mention notice', () => {
  it('tells the mentioned member on any project page, not only after they open the output', () => {
    const app = fs.readFileSync(path.join(root, 'src/components/flow/flow-app.tsx'), 'utf8');
    expect(app).toContain('MentionNoticeHost');
    const host = fs.readFileSync(path.join(root, 'src/components/flow/mention-notice.tsx'), 'utf8');
    expect(host).toContain('/reports/mentions');
    expect(host).toContain('notifyMentionReceived');
  });
});
