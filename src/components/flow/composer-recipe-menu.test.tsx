import { fireEvent, render, screen } from '@testing-library/react';
import { composerRecipeOptions } from '@/lib/recipe-instructions';
import { ComposerRecipeMenu } from './composer-recipe-menu';

const RECIPES = [
  { id: 'a', name: 'Net Promoter Score', hint: 'Any 0 to 10 recommend question' },
  { id: 'b', name: 'Brand funnel', hint: '' },
];

describe('ComposerRecipeMenu', () => {
  it.each([
    [null, 'Recipe ▾'],
    ['a', 'Recipe · Net Promoter Score ▾'],
    ['gone', 'Recipe ▾'],
  ])('labels the button for pick %s', (selectedId, label) => {
    render(<ComposerRecipeMenu recipes={RECIPES} selectedId={selectedId} onChange={jest.fn()} />);
    expect(
      screen.getByRole('button', { name: 'Choose a recipe for this message' })
    ).toHaveTextContent(label);
  });

  it.each([
    ['Net Promoter Score', 'a'],
    ['Brand funnel', 'b'],
    ['Let Tensr choose', null],
  ])('picks %s for the next message', (name, expected) => {
    const onChange = jest.fn();
    render(<ComposerRecipeMenu recipes={RECIPES} selectedId="b" onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Choose a recipe for this message' }));
    fireEvent.click(screen.getByRole('radio', { name: new RegExp(name) }));
    expect(onChange).toHaveBeenCalledWith(expected);
  });

  it('lists starter recipes in the composer before they are Added in the rail', () => {
    // C4 check: pick Satisfaction drivers without Add — menu must list starters.
    const options = composerRecipeOptions(
      [{ recipe_id: 'team-1', name: 'NPS by group', instructions: 'Break by region.' }],
      []
    );
    render(<ComposerRecipeMenu recipes={options} selectedId={null} onChange={jest.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Choose a recipe for this message' }));
    expect(screen.getByRole('radio', { name: /Satisfaction drivers/ })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Brand funnel and awareness/ })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Tracker wave update/ })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /NPS by group/ })).toBeInTheDocument();
  });
});
