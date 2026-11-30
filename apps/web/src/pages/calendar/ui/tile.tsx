import type { ReactNode } from "react";
import { cx } from "~/shared/lib/classes/index.ts";

/**
 * A tile of a plan's page (visual v4, 3.1): a quiet grey face, the corners of the group's ends 22px and the ones that meet a
 * seam 8px, so tiles 4px apart in a `Tiles` read as one block. What stands in a tile has no edge of its own.
 */
export function Tile({
  children,
  className,
}: {
  readonly children: ReactNode;
  readonly className?: string;
}) {
  return (
    <div
      className={cx(
        "overflow-hidden rounded-chip bg-tile first:rounded-t-group last:rounded-b-group",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Tiles of one group: 4px apart; the groups of a page are 24px apart by the page. */
export function Tiles({
  children,
  className,
}: {
  readonly children: ReactNode;
  readonly className?: string;
}) {
  return <div className={cx("flex flex-col gap-seam", className)}>{children}</div>;
}
