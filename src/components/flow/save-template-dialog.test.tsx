import { render, screen, waitFor } from '@testing-library/react';
import { SaveTemplateDialog } from './save-template-dialog';
import { TABLE_SETTINGS_KEEP_LABELS } from '@/lib/project-table-settings';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(),
}));

describe('SaveTemplateDialog Keep list (TEN-196 C1)', () => {
  beforeEach(() => {
    const { flowJson } = jest.requireMock('@/lib/flow-api') as { flowJson: jest.Mock };
    flowJson.mockImplementation((path: string) => {
      if (path.includes('/template-contents')) {
        return Promise.resolve({
          project_name: 'House tracker',
          parts: [
            { key: 'brief', label: 'Study brief', count: 1, available: true },
            {
              key: 'testing',
              label: 'Testing settings',
              count: 1,
              available: true,
              detail: '99% letters',
            },
            {
              key: 'decimals',
              label: 'Decimals',
              count: 1,
              available: true,
              detail: '2 decimal places',
            },
            { key: 'table_styles', label: 'Table styles', count: 1, available: true },
            { key: 'label_text', label: 'Label text', count: 1, available: true },
            { key: 'rules', label: 'Rules', count: 1, available: true },
            { key: 'highlight', label: 'Highlighted answer', count: 1, available: true },
          ],
        });
      }
      return Promise.resolve({});
    });
  });

  it('lists every C1 settings row the Keep card must show', async () => {
    render(
      <SaveTemplateDialog
        open
        onOpenChange={() => undefined}
        projectId="p1"
        projectName="House tracker"
      />
    );
    await waitFor(() => {
      for (const label of TABLE_SETTINGS_KEEP_LABELS) {
        expect(screen.getByText(label)).toBeInTheDocument();
      }
    });
    expect(screen.getByText(/99% letters/i)).toBeInTheDocument();
    expect(screen.getByText(/2 decimal places/i)).toBeInTheDocument();
  });

  it('still lists settings when the wording does not match the ticket', async () => {
    const { flowJson } = jest.requireMock('@/lib/flow-api') as { flowJson: jest.Mock };
    flowJson.mockResolvedValueOnce({
      project_name: 'Wave study',
      parts: TABLE_SETTINGS_KEEP_LABELS.map((label, index) => ({
        key: ['testing', 'decimals', 'table_styles', 'label_text', 'rules'][index],
        label,
        count: 1,
        available: true,
      })),
    });
    render(<SaveTemplateDialog open onOpenChange={() => undefined} projectId="p2" />);
    await waitFor(() => expect(screen.getByText('Testing settings')).toBeInTheDocument());
    expect(screen.getByRole('button', { name: /Save template/i })).toBeEnabled();
  });
});
