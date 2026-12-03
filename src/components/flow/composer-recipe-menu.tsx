'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/atoms/popover';
import type { ComposerRecipe } from '@/lib/recipe-instructions';

/** Paper "TEN-139 · Composer: recipe picker": choose a recipe for the next message only. */
export function ComposerRecipeMenu({
  recipes,
  selectedId,
  onChange,
}: {
  recipes: ComposerRecipe[];
  selectedId: string | null;
  onChange: (recipeId: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const selected = recipes.find(item => item.id === selectedId) || null;
  const choose = (id: string | null) => {
    onChange(id);
    setOpen(false);
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          className="chat-model-button chat-recipe-button"
          type="button"
          data-active={Boolean(selected)}
          aria-label="Choose a recipe for this message"
        >
          {selected ? `Recipe · ${selected.name}` : 'Recipe'} ▾
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" side="top" className="chat-model-menu">
        <strong>Recipe for this message</strong>
        <div className="chat-model-list" role="radiogroup" aria-label="Recipe">
          <Button
            type="button"
            role="radio"
            aria-checked={!selected}
            data-active={!selected}
            onClick={() => choose(null)}
          >
            <span className="chat-recipe-option">
              <span>Let Tensr choose</span>
              <small>Uses a recipe only when its “when to use” fits</small>
            </span>
            {!selected ? <span>Selected</span> : null}
          </Button>
          {recipes.map(item => (
            <Button
              key={item.id}
              type="button"
              role="radio"
              aria-checked={selectedId === item.id}
              data-active={selectedId === item.id}
              onClick={() => choose(item.id)}
            >
              <span className="chat-recipe-option">
                <span>{item.name}</span>
                {item.hint ? <small>{item.hint}</small> : null}
              </span>
              {selectedId === item.id ? <span>Selected</span> : null}
            </Button>
          ))}
        </div>
        <p>
          Applies to your next message only. House style applies to every message. Manage recipes in
          the Recipes list.
        </p>
      </PopoverContent>
    </Popover>
  );
}
