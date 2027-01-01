import type { ReactNode } from "react";
import { cn } from "../lib/classes/index.ts";
import { Item } from "./item.tsx";
import { Button } from "./waiting-button.tsx";

/**
 * A screen that has nothing yet because the person has not begun: Avara's `item` (card) with the character's picture
 * when the screen is one of those that speak, what gathers here in one line, and under a rule the first thing to do
 * (its verb only, D22). It is not an error and not a list that is empty: a list answers with its line to write (D70);
 * only a screen with nothing on it is this card.
 */
export function EmptyStart({
  line,
  start,
  picture,
  className,
}: {
  readonly line: string;
  readonly start: { readonly label: string; readonly onClick: () => void };
  readonly picture?: ReactNode;
  readonly className?: string;
}) {
  return (
    /* the room around the card is padding: a `Fade fit` measures no margin of what it holds, and cut the card's foot by it */
    <div className={cn("px-margin py-6", className)}>
      <Item
        variant="card"
        media={picture}
        title={line}
        actions={
          <Button size="touch" onClick={start.onClick}>
            {start.label}
          </Button>
        }
      />
    </div>
  );
}
