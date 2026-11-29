import type { ReactNode } from "react";
import { cn } from "cn";
import { Button } from "./waiting-button.tsx";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader } from "./empty.tsx";

/**
 * A screen that has nothing yet because the person has not begun: what gathers here in one line, and the first thing to
 * do. It is not an error and not a sentence about a day that is empty: a line about the place and one way to begin. `picture`
 * is the character's, when the screen is one of those that speak.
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
    <Empty data-slot="empty-start" className={cn("flex-none border-0 px-page py-8", className)}>
      <EmptyHeader>
        {picture}
        <EmptyDescription className="text-body text-foreground">{line}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button size="touch" onClick={start.onClick}>
          {start.label}
        </Button>
      </EmptyContent>
    </Empty>
  );
}
