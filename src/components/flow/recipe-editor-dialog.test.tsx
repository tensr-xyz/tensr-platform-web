import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { RecipeEditorDialog } from './recipe-editor-dialog';

const flowJson = jest.fn();
jest.mock('@/lib/flow-api', () => ({ flowJson: (...args: unknown[]) => flowJson(...args) }));

function open(recipe: Record<string, unknown>) {
  render(
    <RecipeEditorDialog
      recipe={{ recipe_id: 'r1', version: 2, name: 'Pack', ...recipe }}
      open
      onOpenChange={jest.fn()}
    />
  );
}

function savedBody() {
  return JSON.parse(flowJson.mock.calls[0][1].body);
}

describe('recipe editor table defaults', () => {
  beforeEach(() => {
    flowJson.mockReset();
    flowJson.mockResolvedValue({ recipe_id: 'r1', version: 3, name: 'Pack' });
  });

  it.each([
    [{ decimal_places: 0, show_bases: true }, '0', true],
    [{ decimal_places: 2 }, '2', false],
    [{}, 'Tensr decides', false],
  ])('shows the saved settings %j', (defaults, pressed, bases) => {
    open({ table_defaults: defaults });
    expect(screen.getByRole('button', { name: pressed })).toHaveAttribute('aria-pressed', 'true');
    const checkbox = screen.getByRole('checkbox', { name: 'Show the base on every table' });
    expect(checkbox).toHaveAttribute('aria-checked', String(bases));
  });

  it.each([
    ['1', true, { decimal_places: 1, show_bases: true }],
    ['0', false, { decimal_places: 0 }],
    ['Tensr decides', false, {}],
  ])('saves decimals %s and bases %s as %j', async (choice, bases, expected) => {
    open({ table_defaults: { decimal_places: 2 } });
    fireEvent.click(screen.getByRole('button', { name: choice }));
    if (bases) {
      fireEvent.click(screen.getByRole('checkbox', { name: 'Show the base on every table' }));
    }
    fireEvent.click(screen.getByRole('button', { name: 'Save recipe' }));
    await waitFor(() => expect(flowJson).toHaveBeenCalled());
    expect(savedBody().table_defaults).toEqual(expected);
  });
});
