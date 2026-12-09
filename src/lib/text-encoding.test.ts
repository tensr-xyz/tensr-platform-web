import {
  detectTextEncoding,
  encodingOptionsFor,
  isDelimitedTextUpload,
  isUtf8Family,
  needsEncodingPicker,
} from './text-encoding';

function encode(text: string, encoding: string): Uint8Array {
  if (encoding === 'utf-8' || encoding === 'utf-8-sig') {
    const body = Uint8Array.from(Buffer.from(text, 'utf8'));
    if (encoding === 'utf-8') return body;
    const out = new Uint8Array(3 + body.length);
    out.set([0xef, 0xbb, 0xbf], 0);
    out.set(body, 3);
    return out;
  }
  // Minimal Latin-1 / cp1252 for ASCII + a few Western bytes.
  const bytes = Array.from(text, ch => {
    const code = ch.charCodeAt(0);
    if (code < 256) return code;
    throw new Error(`char ${ch} not in latin-1`);
  });
  return Uint8Array.from(bytes);
}

describe('text encoding probe (TEN-160 C1)', () => {
  it('knows which names are delimited text under any common suffix', () => {
    for (const name of ['a.csv', 'b.TSV', 'c.tab', 'd.txt', 'e.dat']) {
      expect(isDelimitedTextUpload(name)).toBe(true);
    }
    for (const name of ['a.xlsx', 'b.xlsb', 'c.sav', 'd.zip']) {
      expect(isDelimitedTextUpload(name)).toBe(false);
    }
  });

  it.each([
    ['plain utf-8', 'name,city\nZoë,Köln\n', 'utf-8', 'utf-8'],
    ['utf-8 with BOM', 'a,b\n1,2\n', 'utf-8-sig', 'utf-8-sig'],
    ['windows curly quotes', 'label,n\nHe said \x93yes\x94,1\n', 'latin-1', 'cp1252'],
  ])('detects %s', (_label, text, how, expected) => {
    const bytes =
      how === 'latin-1'
        ? Uint8Array.from(text.split('').map(ch => ch.charCodeAt(0)))
        : encode(text, how);
    expect(detectTextEncoding(bytes)).toBe(expected);
  });

  it('shows the picker only for non-UTF-8 text files', () => {
    const utf8 = encode('a,b\n1,2\n', 'utf-8');
    const win = Uint8Array.from(
      'label,n\nHe said \x93yes\x94,1\n'.split('').map(ch => ch.charCodeAt(0))
    );
    expect(needsEncodingPicker('wave.csv', utf8)).toBe(false);
    expect(needsEncodingPicker('wave.csv', win)).toBe(true);
    expect(needsEncodingPicker('wave.xlsx', win)).toBe(false);
  });

  it('lists the detected encoding first among the picker choices', () => {
    const options = encodingOptionsFor('cp1252');
    expect(options[0]?.id).toBe('cp1252');
    expect(options.map(o => o.id)).toEqual(
      expect.arrayContaining(['utf-8', 'cp1252', 'latin-1', 'utf-16'])
    );
    expect(isUtf8Family('utf-8-sig')).toBe(true);
    expect(isUtf8Family('cp1252')).toBe(false);
  });
});
