import {
  clientFileTooLargeMessage,
  FREE_UPLOAD_BYTES,
  PAID_UPLOAD_BYTES,
  sqlProblem,
  uploadCapFromEntitlements,
} from '@/lib/data-sources';

const MB = 1024 * 1024;

describe('sqlProblem', () => {
  it('asks for the missing connection field across dialects', () => {
    expect(
      sqlProblem({
        dialect: 'postgres',
        host: '',
        user: 'u',
        password: 'p',
        database: 'd',
        query: 'select 1',
        table: '',
      })
    ).toMatch(/host/i);
    expect(
      sqlProblem({
        dialect: 'snowflake',
        account: '',
        user: 'u',
        password: 'p',
        database: 'd',
        query: '',
        table: 't',
      })
    ).toMatch(/account/i);
    expect(
      sqlProblem({
        dialect: 'mysql',
        host: 'h',
        user: 'u',
        password: 'p',
        database: 'd',
        query: '',
        table: '',
      })
    ).toMatch(/query|table/i);
  });
});

describe('upload limit before bytes leave', () => {
  it('uses plan caps and names 100 MB on free for a 150 MB file', () => {
    expect(uploadCapFromEntitlements({ plan_code: 'trial' })).toBe(FREE_UPLOAD_BYTES);
    expect(uploadCapFromEntitlements({ plan_code: 'pro' })).toBe(PAID_UPLOAD_BYTES);
    expect(uploadCapFromEntitlements({ max_upload_bytes: 50 * MB })).toBe(50 * MB);
    const message = clientFileTooLargeMessage({
      filename: 'wave.sav',
      nbytes: 150 * MB,
      cap: FREE_UPLOAD_BYTES,
      planCode: 'trial',
    });
    expect(message).toContain('150 MB');
    expect(message).toContain('100 MB');
    expect(message).toMatch(/trial/i);
  });
});
