export type AgentVersion = 'v2';

/** Chat always uses v2. No stored value can select another loop. */
export function storedAgentVersion(_value: unknown): AgentVersion {
  return 'v2';
}

export function resolveAgentVersion(_input: {
  isPersonalAccount: boolean;
  userAgentVersion?: string | null;
  organizationAgentVersion?: string | null;
}): AgentVersion {
  return 'v2';
}
