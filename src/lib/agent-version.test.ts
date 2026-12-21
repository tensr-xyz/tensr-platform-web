import { resolveAgentVersion, storedAgentVersion } from './agent-version';

describe('resolveAgentVersion', () => {
  it('always uses v2, including a stored v1', () => {
    expect(storedAgentVersion('v1')).toBe('v2');
    expect(
      resolveAgentVersion({
        isPersonalAccount: false,
        userAgentVersion: 'v2',
        organizationAgentVersion: 'v1',
      })
    ).toBe('v2');
  });
});
