import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import {
  ProjectFieldsFilterBar,
  ProjectFieldsManagerDialog,
  ProjectFieldValueEditors,
} from './project-fields-panel';
import { resetProjectFieldsLoadCache } from './project-fields';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(),
}));

const defs = [
  {
    id: 'f-client',
    name: 'Client',
    choice: 'single' as const,
    required: true,
    options: ['Harbour Group', 'Ridge Co'],
  },
  {
    id: 'f-method',
    name: 'Method',
    choice: 'multiple' as const,
    required: false,
    options: ['Survey', 'Interviews'],
  },
];

function projectFieldGets(flowJson: jest.Mock) {
  return flowJson.mock.calls.filter(
    call =>
      call[0] === '/api/project-fields' && (!call[1] || !call[1].method || call[1].method === 'GET')
  );
}

describe('Project fields UI (TEN-306 C25 / J1)', () => {
  beforeEach(() => {
    resetProjectFieldsLoadCache();
    const { flowJson } = jest.requireMock('@/lib/flow-api') as { flowJson: jest.Mock };
    flowJson.mockReset();
    flowJson.mockImplementation((path: string, init?: { method?: string; body?: string }) => {
      if (path === '/api/project-fields' && (!init || !init.method || init.method === 'GET')) {
        return Promise.resolve({
          fields: defs,
          suggested: ['Client', 'Brand', 'Market', 'Method'],
        });
      }
      if (path === '/api/project-fields' && init?.method === 'PUT') {
        const body = JSON.parse(String(init.body || '{}')) as {
          fields?: Array<{ name: string; options?: string[]; options_text?: string }>;
        };
        const normalised = (body.fields || []).map((row, index) => ({
          id: `saved-${index}`,
          name: row.name,
          choice: 'single',
          required: false,
          options: row.options?.length
            ? row.options
            : String(row.options_text || '')
                .split('\n')
                .map(part => part.trim())
                .filter(Boolean),
        }));
        return Promise.resolve({ fields: normalised });
      }
      return Promise.resolve({});
    });
  });

  it('loads the manager and saves pasted options', async () => {
    const onSaved = jest.fn();
    render(<ProjectFieldsManagerDialog open onOpenChange={() => undefined} onSaved={onSaved} />);
    expect(await screen.findByRole('heading', { name: 'Project fields' })).toBeInTheDocument();
    const options = await screen.findByLabelText(/Field 1 options/i);
    fireEvent.change(options, { target: { value: 'Atlas\nBeacon' } });

    fireEvent.click(screen.getByRole('button', { name: '+ Brand' }));
    expect(screen.getByDisplayValue('Brand')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Save fields' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const saved = onSaved.mock.calls[0]![0] as Array<{ name: string; options: string[] }>;
    expect(saved.some(row => row.name === 'Client' && row.options.includes('Atlas'))).toBe(true);
    expect(saved.some(row => row.name === 'Brand')).toBe(true);
  });

  it('opens + Filter menu above the page and keeps Apply disabled until both picks exist', () => {
    const onChange = jest.fn();
    render(<ProjectFieldsFilterBar definitions={defs} filters={[]} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: '+ Filter' }));
    const menu = screen.getByRole('dialog', { name: 'Add field filter' });
    expect(menu).toBeInTheDocument();
    expect(Number.parseInt(String(menu.style.zIndex || '0'), 10)).toBeGreaterThanOrEqual(200);
    expect(within(menu).getByRole('button', { name: 'Apply filter' })).toBeDisabled();
    expect(within(menu).getByLabelText('Filter field')).toBeInTheDocument();
    expect(within(menu).getByLabelText('Filter value')).toBeInTheDocument();
  });

  it('shows Client filter chip and clears it with a click', () => {
    const onChange = jest.fn();
    render(
      <ProjectFieldsFilterBar
        definitions={defs}
        filters={[{ field: 'Client', value: 'Harbour Group' }]}
        onChange={onChange}
      />
    );
    expect(screen.getByText('Harbour Group')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Clear Client filter'));
    expect(onChange).toHaveBeenCalledWith([]);
  });

  it('edits single and multi field values for New project', () => {
    const onChange = jest.fn();
    render(
      <ProjectFieldValueEditors
        definitions={defs}
        values={{ 'f-client': 'Harbour Group' }}
        onChange={onChange}
      />
    );
    expect(screen.getByLabelText('Client')).toBeInTheDocument();
    const interviews = screen.getByLabelText('Interviews');
    fireEvent.click(interviews);
    expect(onChange).toHaveBeenCalled();
    const next = onChange.mock.calls[0]![0] as Record<string, string | string[]>;
    expect(next['f-method']).toEqual(['Interviews']);
  });

  it('manager dialog exposes ChoiceSelect triggers for field settings', async () => {
    render(<ProjectFieldsManagerDialog open onOpenChange={() => undefined} />);
    await screen.findByRole('heading', { name: 'Project fields' });
    const dialog = screen.getByRole('dialog');
    const choice = await screen.findByLabelText(/Field 1 choice/i);
    expect(dialog.contains(choice)).toBe(true);
    expect(Number.parseInt(getComputedStyle(dialog).zIndex || '200', 10)).toBeGreaterThanOrEqual(
      200
    );
  });

  it.each([
    { remounts: 5, label: 'five parent re-renders while open' },
    { remounts: 12, label: 'twelve parent re-renders while open' },
    { remounts: 15, label: 'fifteen parent re-renders while open (QA loop size)' },
  ])('loads project fields once across $label (Fails if: refetch loop)', async ({ remounts }) => {
    const { flowJson } = jest.requireMock('@/lib/flow-api') as { flowJson: jest.Mock };
    const view = render(<ProjectFieldsManagerDialog open onOpenChange={() => undefined} />);
    expect(await screen.findByRole('heading', { name: 'Project fields' })).toBeInTheDocument();
    for (let i = 0; i < remounts; i += 1) {
      view.rerender(<ProjectFieldsManagerDialog open onOpenChange={() => undefined} />);
      fireEvent.change(screen.getByLabelText(/Field 1 options/i), {
        target: { value: `Opt-${i}\nOpt-B` },
      });
    }
    await waitFor(() => expect(projectFieldGets(flowJson).length).toBe(1));
    expect(projectFieldGets(flowJson).length).toBe(1);
  });

  it('dedupes concurrent GETs from dialog + hook remounts via shared cache', async () => {
    const { flowJson } = jest.requireMock('@/lib/flow-api') as { flowJson: jest.Mock };
    const { useProjectFieldDefinitions } = await import('./project-fields-panel');
    function HookHost() {
      useProjectFieldDefinitions();
      return <ProjectFieldsManagerDialog open onOpenChange={() => undefined} />;
    }
    const first = render(<HookHost />);
    await screen.findByRole('heading', { name: 'Project fields' });
    first.unmount();
    render(<HookHost />);
    await screen.findByRole('heading', { name: 'Project fields' });
    expect(projectFieldGets(flowJson).length).toBe(1);
  });
});
