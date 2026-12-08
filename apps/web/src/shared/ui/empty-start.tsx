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
    <Item
      variant="card"
      media={picture}
      title={line}
      actions={
        <Button size="touch" onClick={start.onClick}>
          {start.label}
        </Button>
      }
      className={cn("mx-margin my-6 w-auto", className)}
    />
  );
}
