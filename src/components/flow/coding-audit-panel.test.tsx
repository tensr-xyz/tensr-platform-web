/**
 * @jest-environment jsdom
 */
import { render, screen, waitFor } from '@testing-library/react';
import { CodingAuditPanel } from './coding-audit-panel';

const flowJson = jest.fn();

jest.mock('@/lib/flow-api', () => ({
  flowJson: (...args: unknown[]) => flowJson(...args),
}));

describe('CodingAuditPanel', () => {
  beforeEach(() => {
    flowJson.mockReset();
  });

  it('loads project audit and shows who / when / old → new', async () => {
    flowJson.mockResolvedValue({
      entries: [
        {
          id: '1',
          created_at: new Date().toISOString(),
          actor_kind: 'user',
          actor_label: 'Ollie',
          what_changed: 'Price → Service',
          old_value: 'Price',
          new_value: 'Service',
          effect: '1 passage',
          passage_id: 'p1',
        },
      ],
    });
    render(<CodingAuditPanel projectId="proj-1" passageId="p1" />);
    await waitFor(() => expect(screen.getByText('Price → Service')).toBeInTheDocument());
    expect(screen.getByText('Ollie')).toBeInTheDocument();
    expect(screen.getByText('1 passage')).toBeInTheDocument();
    expect(flowJson).toHaveBeenCalledWith(
      expect.stringContaining('/api/projects/proj-1/coding-audit?passage_id=p1')
    );
  });

  it('loads dataset audit for the 4h review queue', async () => {
    flowJson.mockResolvedValue({
      entries: [
        {
          id: '2',
          created_at: '2026-12-08T10:00:00Z',
          actor_kind: 'ai',
          actor_label: 'Coder',
          what_changed: 'Added code "Wait"',
          new_value: 'Wait',
          effect: '1 answer',
        },
      ],
    });
    render(<CodingAuditPanel datasetId="ds-9" />);
    await waitFor(() => expect(screen.getByText(/Added code "Wait"/)).toBeInTheDocument());
    expect(screen.getByText(/Coder/)).toBeInTheDocument();
    expect(screen.getByText(/AI/)).toBeInTheDocument();
    expect(flowJson).toHaveBeenCalledWith('/datasets/ds-9/coding-audit');
  });

  it('shows an empty state when there are no entries', async () => {
    flowJson.mockResolvedValue({ entries: [] });
    render(<CodingAuditPanel projectId="proj-1" />);
    await waitFor(() =>
      expect(screen.getByText(/No code changes recorded yet/i)).toBeInTheDocument()
    );
  });

  it('shows per-passage assigner diagnostics from Coding history (TEN-303 C8)', async () => {
    flowJson.mockResolvedValue({
      entries: [
        {
          id: 'a1',
          created_at: new Date().toISOString(),
          actor_kind: 'ai',
          actor_label: 'Coder',
          action: 'assign',
          what_changed:
            'Assign · Atmosphere / seating: kept (model; quote accepted as answer span); Speed / queue: dropped (quote not an answer span; retry empty; no keyword evidence)',
          effect: 'cache miss · 1 kept · 2 returned · model=ok · raw=48B · text=en',
          passage_id: 'p-atm',
        },
      ],
    });
    render(<CodingAuditPanel projectId="proj-1" passageId="p-atm" title="Coding history" />);
    await waitFor(() =>
      expect(screen.getByText(/Assign · Atmosphere \/ seating: kept/i)).toBeInTheDocument()
    );
    expect(screen.getByText(/cache miss/i)).toBeInTheDocument();
    expect(screen.getByText(/Speed \/ queue: dropped/i)).toBeInTheDocument();
    expect(flowJson).toHaveBeenCalledWith(
      expect.stringContaining('/api/projects/proj-1/coding-audit?passage_id=p-atm')
    );
  });
});
