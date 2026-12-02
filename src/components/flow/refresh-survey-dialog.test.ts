import { FALLBACK_CONNECTORS } from '@/lib/survey-connectors';
import { refreshFields } from './refresh-survey-dialog';

describe('refresh asks only for logins', () => {
  it.each(FALLBACK_CONNECTORS.map(row => [row.id, row] as const))(
    '%s: no server, region or brand name is asked again',
    (_id, connector) => {
      const fields = refreshFields(connector).fields || [];
      expect(fields.length).toBeGreaterThan(0);
      expect(fields.every(field => field.secret)).toBe(true);
    }
  );

  it('falls back to a known platform when the catalog has not loaded', () => {
    expect((refreshFields(undefined).fields || []).length).toBeGreaterThan(0);
  });
});
