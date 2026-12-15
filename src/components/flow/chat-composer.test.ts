import { attachmentChipLabel, insertColumnMention, readChatAttachments } from './chat-composer';

describe('chat composer', () => {
  it('inserts a column in place of the @', () => {
    expect(insertColumnMention('Compare @', 'region')).toBe('Compare region');
    expect(insertColumnMention('Compare', 'region')).toBe('Compare region');
    expect(insertColumnMention('', 'comments')).toBe('comments');
  });

  it('reads a csv attachment and rejects a type the upload path does not take', async () => {
    const csv = new File(['a,b\n1,2\n'], 'extra.csv', { type: 'text/csv' });
    const exe = new File(['no'], 'run.exe', { type: 'application/octet-stream' });
    const big = new File(['x'], 'big.csv', { type: 'text/csv' });
    Object.defineProperty(big, 'size', { value: 9 * 1024 * 1024 });
    const result = await readChatAttachments([csv, exe, big]);
    expect(result.accepted).toEqual([
      { filename: 'extra.csv', content_base64: btoa('a,b\n1,2\n') },
    ]);
    expect(result.rejected.join(' ')).toContain('run.exe');
    expect(result.rejected.join(' ')).toContain('larger than 8 MB');
  });

  it('takes a deck and a Word report as context only', async () => {
    const deck = new File(['deck'], 'client deck.pptx');
    const report = new File(['doc'], 'findings.docx');
    const pdf = new File(['pdf'], 'slides.pdf');
    const exe = new File(['x'], 'run.exe');
    const result = await readChatAttachments([deck, report, pdf, exe]);
    expect(result.accepted.map(item => item.filename)).toEqual([
      'client deck.pptx',
      'findings.docx',
      'slides.pdf',
    ]);
    expect(result.accepted.every(item => item.role === 'context')).toBe(true);
    expect(attachmentChipLabel(result.accepted[0]!)).toBe('client deck.pptx · context only');
    expect(result.rejected).toHaveLength(1);
    expect(result.rejected[0]).toMatch(/^run\.exe must be /);
  });

  it('rejects a fifth context file and an oversized image', async () => {
    const files = [1, 2, 3, 4, 5].map(i => new File(['x'], `note${i}.txt`));
    const fifth = await readChatAttachments(files);
    expect(fifth.accepted).toHaveLength(4);
    expect(fifth.rejected.join(' ')).toContain('at most 4');

    const bigImage = new File(['x'], 'shot.png');
    Object.defineProperty(bigImage, 'size', { value: 6 * 1024 * 1024 });
    const oversized = await readChatAttachments([bigImage]);
    expect(oversized.accepted).toHaveLength(0);
    expect(oversized.rejected.join(' ')).toContain('5 MB');
  });
});
