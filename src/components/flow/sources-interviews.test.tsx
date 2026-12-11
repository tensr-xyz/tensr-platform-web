/**
 * TEN-301 C2: Sources Q0 — Interviews connect tile and connected card.
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { SourcesInterviewsConnectedCard, SourcesInterviewsConnectTile } from './sources-interviews';

jest.mock('next/link', () => {
  return ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  );
});

describe('Sources interviews surfaces (TEN-301 C2 Q0)', () => {
  it('SourcesScreen wires the Q0 Interviews tile and Add interviews dialog', () => {
    const source = require('fs').readFileSync(
      require('path').join(__dirname, 'sources-screen.tsx'),
      'utf8'
    ) as string;
    expect(source).toContain('SourcesInterviewsConnectTile');
    expect(source).toContain('SourcesInterviewsConnectedCard');
    expect(source).toContain('AddInterviewsDialog');
  });

  it('renders the Interviews connect tile and opens Add interviews', () => {
    const onOpen = jest.fn();
    render(<SourcesInterviewsConnectTile onOpen={onOpen} />);
    fireEvent.click(screen.getByTestId('sources-interviews-connect'));
    expect(onOpen).toHaveBeenCalled();
    expect(screen.getByText('Interviews')).toBeInTheDocument();
    expect(screen.getByText(/Otter, Rev/)).toBeInTheDocument();
  });

  it('hides the connected card when count is zero', () => {
    const { container } = render(
      <SourcesInterviewsConnectedCard projectId="p1" count={0} onOpen={() => undefined} />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('shows interview count and Open link on the connected card', () => {
    render(
      <SourcesInterviewsConnectedCard projectId="proj-9" count={12} onOpen={() => undefined} />
    );
    expect(screen.getByTestId('sources-interviews-connected')).toBeInTheDocument();
    expect(screen.getByText('12 depth interviews')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Open/ })).toHaveAttribute(
      'href',
      '/flow/p/proj-9/interviews'
    );
  });
});
