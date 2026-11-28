import { useId, type ReactNode } from "react";
import { SectionTitle } from "~/shared/ui/index.ts";

/**
 * The corners of a tile of a group: the first tile's top and the last one's bottom are the group's (22px), the corners
 * that meet a seam are 8px, so tiles 4px apart read as one block (visual v4, 3.1). A tile that stands alone has all four.
 */
export const TILE = "overflow-hidden rounded-chip first:rounded-t-group last:rounded-b-group";

/**
 * One group of the 할 일 tab: its name (and a button at the end of the name's line), then its tiles 4px apart. The tiles
 * are the `li`s of the list it is given; the groups are 24px apart by the page.
 */
export function TileGroup({
  title,
  action,
  children,
}: {
  readonly title: string;
  readonly action?: ReactNode;
  /** The tiles: `li`s, in the order they stand. */
  readonly children: ReactNode;
}) {
  const heading = useId();
  return (
    <section aria-labelledby={heading} className="flex flex-col gap-2">
      <div className="flex min-h-target items-center justify-between gap-3">
        <SectionTitle id={heading}>{title}</SectionTitle>
        {action}
      </div>
      <ul className="flex flex-col gap-seam">{children}</ul>
    </section>
  );
}
