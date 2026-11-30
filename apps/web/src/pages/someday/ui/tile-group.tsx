import { useId, type ReactNode } from "react";
import { Card, SectionTitle } from "~/shared/ui/index.ts";

/** A line of a group's card: the corner of a control, on the card's own face (a press or the chosen one gives it another). */
export const TILE = "overflow-hidden rounded-control";

/**
 * One group of the 할 일 tab: its name, then its lines in one card (Avara's `ui-card` holding `item`s, D47: what is alike
 * stands together on one surface, apart from the other groups). The lines are the `li`s of the list it is given; the
 * groups are 24px apart by the page.
 */
export function TileGroup({
  title,
  children,
}: {
  readonly title: string;
  /** The lines: `li`s, in the order they stand. */
  readonly children: ReactNode;
}) {
  const heading = useId();
  return (
    <section aria-labelledby={heading} className="flex flex-col gap-2">
      <div className="flex min-h-target items-center">
        <SectionTitle id={heading}>{title}</SectionTitle>
      </div>
      <Card className="p-1.5">
        <ul className="flex flex-col gap-0.5">{children}</ul>
      </Card>
    </section>
  );
}
