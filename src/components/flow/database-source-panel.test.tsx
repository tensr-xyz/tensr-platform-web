import { fireEvent, render, screen } from '@testing-library/react';
import { DatabaseSourcePanel } from '@/components/flow/database-source-panel';

describe('DatabaseSourcePanel', () => {
  it('shows dialects and asks for a host before importing', () => {
    render(<DatabaseSourcePanel onImported={jest.fn()} onCancel={jest.fn()} />);
    expect(screen.getByText('Database / Snowflake')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Postgres' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Snowflake' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Import query' }));
    expect(screen.getByRole('alert').textContent).toMatch(/host/i);
  });
});
