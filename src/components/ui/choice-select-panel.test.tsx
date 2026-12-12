/**
 * TEN-149 C4: inspector From / Written from listboxes must take mouse clicks
 * (hit area aligned with the drawn options) and show the selected table on the
 * trigger afterwards — never a stale earlier T{n} label.
 */
import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { ChoiceSelect } from './select';

beforeAll(() => {
  Element.prototype.scrollIntoView = jest.fn();
});

function PanelPicker({
  options,
  initial = '',
  searchable = true,
}: {
  options: { value: string; label: string }[];
  initial?: string;
  searchable?: boolean;
}) {
  const [value, setValue] = useState(initial);
  return (
    <div className="report-editor-inspector" style={{ width: 292, padding: 18 }}>
      <label className="report-editor-field">
        <span>Written from</span>
        <ChoiceSelect
          className="report-editor-select"
          aria-label="Commentary table"
          noun="table"
          searchable={searchable}
          value={value}
          onValueChange={setValue}
          options={[{ value: '', label: 'Not linked to a table' }, ...options]}
        />
      </label>
      <p data-testid="picked">{value || 'none'}</p>
    </div>
  );
}

describe('ChoiceSelect in the report inspector (TEN-149 C4)', () => {
  const tables = [
    { value: 'tbl-reach', label: 'T1 · Reach is 90.6% for a 2-brand portfolio' },
    { value: 'tbl-heard', label: 'T2 · Have you heard of Brew & Co?' },
    { value: 'tbl-sat', label: 'T6 · Satisfaction by region' },
  ];

  it.each([
    { pick: /T2 · Have you heard/, id: 'tbl-heard', labelBit: 'Have you heard' },
    { pick: /T6 · Satisfaction by region/, id: 'tbl-sat', labelBit: 'Satisfaction by region' },
    { pick: /T1 · Reach is 90\.6%/, id: 'tbl-reach', labelBit: 'Reach is 90.6%' },
  ])(
    'mouse click on $labelBit selects it and the trigger shows that label',
    async ({ pick, id, labelBit }) => {
      render(<PanelPicker options={tables} />);
      const trigger = screen.getByRole('combobox', { name: 'Commentary table' });
      expect(trigger.textContent || '').toMatch(/Not linked/);
      fireEvent.click(trigger);
      const option = await screen.findByRole('option', { name: pick });
      fireEvent.pointerDown(option, { button: 0 });
      fireEvent.click(option);
      expect(screen.getByTestId('picked').textContent).toBe(id);
      expect(trigger.textContent || '').toContain(labelBit);
      expect(trigger.textContent || '').not.toMatch(/Not linked/);
    }
  );

  it.each([
    { search: 'Satisfaction', id: 'tbl-sat', labelBit: 'Satisfaction by region' },
    { search: 'heard', id: 'tbl-heard', labelBit: 'Have you heard' },
    { search: 'Reach', id: 'tbl-reach', labelBit: 'Reach is 90.6%' },
  ])(
    'keyboard search + Enter selects $labelBit and the trigger shows it',
    async ({ search, id, labelBit }) => {
      render(<PanelPicker options={tables} />);
      const trigger = screen.getByRole('combobox', { name: 'Commentary table' });
      fireEvent.click(trigger);
      const input = await screen.findByPlaceholderText(/Search tables/i);
      fireEvent.change(input, { target: { value: search } });
      fireEvent.keyDown(input, { key: 'ArrowDown' });
      fireEvent.keyDown(input, { key: 'Enter' });
      expect(screen.getByTestId('picked').textContent).toBe(id);
      expect(trigger.textContent || '').toContain(labelBit);
      expect(trigger.textContent || '').not.toMatch(/Not linked/);
    }
  );

  it('keeps the chosen table on the trigger after picking a later T number (no stale T1)', async () => {
    render(<PanelPicker options={tables} initial="tbl-reach" />);
    const trigger = screen.getByRole('combobox', { name: 'Commentary table' });
    expect(trigger.textContent || '').toMatch(/T1 ·/);
    fireEvent.click(trigger);
    fireEvent.click(await screen.findByRole('option', { name: /T6 · Satisfaction/ }));
    expect(screen.getByTestId('picked').textContent).toBe('tbl-sat');
    expect(trigger.textContent || '').toMatch(/T6 · Satisfaction by region/);
    expect(trigger.textContent || '').not.toMatch(/T1 ·/);
  });
});

describe('SelectContent class contract (TEN-149 C4 hit area)', () => {
  it('does not apply translate-y offset classes that desync pointer hits', () => {
    function Few({ onPick }: { onPick: (v: string) => void }) {
      return (
        <ChoiceSelect
          aria-label="Source table"
          value=""
          onValueChange={onPick}
          searchable={false}
          options={[
            { value: '', label: 'Choose a table' },
            { value: 'a', label: 'T1 · Alpha' },
            { value: 'b', label: 'T2 · Beta' },
            { value: 'c', label: 'T3 · Gamma' },
          ]}
        />
      );
    }
    const onPick = jest.fn();
    render(<Few onPick={onPick} />);
    fireEvent.click(screen.getByRole('combobox', { name: 'Source table' }));
    const list = screen.getByRole('listbox');
    expect(list.className).not.toMatch(/translate-y-1/);
    expect(list.className).not.toMatch(/data-\[side=bottom\]:translate-y/);
    const option = within(list).getByRole('option', { name: 'T2 · Beta' });
    fireEvent.click(option);
    expect(onPick).toHaveBeenCalledWith('b');
  });

  it('shows the selected label on the Select trigger after a change (no stale T1)', () => {
    function Few() {
      const [value, setValue] = useState('a');
      return (
        <ChoiceSelect
          aria-label="Source table"
          value={value}
          onValueChange={setValue}
          searchable={false}
          options={[
            { value: 'a', label: 'T1 · Reach is 90.6%' },
            { value: 'b', label: 'T6 · Satisfaction by region' },
            { value: 'c', label: 'T2 · Heard of brand' },
          ]}
        />
      );
    }
    render(<Few />);
    const trigger = screen.getByRole('combobox', { name: 'Source table' });
    expect(trigger.textContent || '').toMatch(/T1 · Reach/);
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('option', { name: 'T6 · Satisfaction by region' }));
    expect(trigger.textContent || '').toMatch(/T6 · Satisfaction by region/);
    expect(trigger.textContent || '').not.toMatch(/T1 ·/);
  });
});
