import { fireEvent, render, screen } from '@testing-library/react';
import { ExplainThisPanel } from './explain-this-panel';

jest.mock('@/utils/auth', () => ({ getStytchBearerForTensrApi: () => 'jwt' }));

const push = jest.fn();

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
}));

describe('ExplainThisPanel', () => {
  beforeEach(() => {
    push.mockReset();
    Object.defineProperty(window, 'sessionStorage', {
      configurable: true,
      value: { setItem: jest.fn(), getItem: jest.fn(), removeItem: jest.fn() },
    });
  });

  it('opens the Paper 10g explanation card from Explain this', () => {
    render(
      <ExplainThisPanel
        title="T7 · Satisfaction by region"
        lead="London (63%) is significantly lower than the total (71%)."
        checks={['Low base on Wales']}
        footnote="weighted data · 95% confidence"
        projectId="proj-1"
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Explain this' }));

    expect(screen.getByText('T7 · Satisfaction by region')).toBeInTheDocument();
    expect(screen.getByText(/What stands out:/)).toBeInTheDocument();
    expect(screen.getByText(/London \(63%\)/)).toBeInTheDocument();
    expect(screen.getAllByText(/Low base on Wales/).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Add to report as a note' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ask a follow-up in chat' })).toBeInTheDocument();
  });

  it('seeds chat when Ask a follow-up is chosen', () => {
    render(<ExplainThisPanel title="Banner" lead="East leads at 54%." projectId="proj-9" />);
    fireEvent.click(screen.getByRole('button', { name: 'Explain this' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ask a follow-up in chat' }));
    expect(push).toHaveBeenCalledWith('/flow/p/proj-9/chat');
    expect(window.sessionStorage.setItem).toHaveBeenCalledWith(
      'tensr-chat-draft:proj-9',
      expect.stringContaining('Banner')
    );
  });
});

describe('ExplainThisPanel warning cards (TEN-174)', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    push.mockReset();
    Object.defineProperty(window, 'sessionStorage', {
      configurable: true,
      value: { setItem: jest.fn(), getItem: jest.fn(), removeItem: jest.fn() },
    });
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  const explainOnly = (calls: string[]) =>
    jest.fn(async (_url: string, init?: { body?: string }) => {
      const body = JSON.parse(init?.body || '{}') as { warnings: Array<{ message: string }> };
      const message = body.warnings[0]?.message || '';
      calls.push(message);
      return {
        ok: true,
        json: async () => ({ markdown: `Plain reading of: ${message}`, warnings: [] }),
      } as Response;
    });

  it.each([
    [['Low base on Wales', 'Weights vary a lot']],
    [['Few answers in the last wave', 'Outlier in spend', 'Small base']],
  ])('lists one card per warning and a count (%j)', lines => {
    render(
      <ExplainThisPanel
        title="Output"
        lead="A lead."
        checkItems={lines.map(label => ({ label, warn: true }))}
        projectId="p"
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Explain this' }));
    const group = screen.getByRole('group', { name: 'Warnings on this output' });
    for (const line of lines) expect(group).toHaveTextContent(line);
    expect(group).toHaveTextContent(`${lines.length} warnings on this output`);
  });

  it('explains one warning in its own card without touching the others', async () => {
    const calls: string[] = [];
    global.fetch = explainOnly(calls) as unknown as typeof fetch;
    render(
      <ExplainThisPanel
        title="Output"
        checkItems={[
          { label: 'Low base on Wales', warn: true },
          { label: 'Weights vary a lot', warn: true },
        ]}
        projectId="p"
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Explain this' }));
    fireEvent.click(
      screen.getByRole('button', { name: 'Explain this warning: Weights vary a lot' })
    );
    expect(await screen.findByText('Plain reading of: Weights vary a lot')).toBeInTheDocument();
    expect(calls).toEqual(['Weights vary a lot']);
    expect(screen.queryByText('Plain reading of: Low base on Wales')).toBeNull();
  });

  it.each([2, 4])(
    'Explain all warnings explains each of %i warnings in its own card',
    async count => {
      const calls: string[] = [];
      global.fetch = explainOnly(calls) as unknown as typeof fetch;
      const lines = Array.from({ length: count }, (_, i) => `Warning number ${i + 1}`);
      render(
        <ExplainThisPanel
          title="Output"
          checkItems={lines.map(label => ({ label, warn: true }))}
          projectId="p"
        />
      );
      fireEvent.click(screen.getByRole('button', { name: 'Explain all warnings' }));
      for (const line of lines) {
        expect(await screen.findByText(`Plain reading of: ${line}`)).toBeInTheDocument();
      }
      expect(calls.sort()).toEqual([...lines].sort());
    }
  );

  it('shows no warning cards when nothing was flagged', () => {
    render(<ExplainThisPanel title="Output" lead="Fine." checks={['Weighted data']} />);
    fireEvent.click(screen.getByRole('button', { name: 'Explain this' }));
    expect(screen.queryByRole('group', { name: 'Warnings on this output' })).toBeNull();
  });
});
