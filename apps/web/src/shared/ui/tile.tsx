import type { ReactNode } from "react";
import { cx } from "../lib/classes/index.ts";
import { Input } from "./input.tsx";

/**
 * A tile of a page that changes what is there (a plan, a to-do, a rest; visual v4, 3.1): a quiet grey face, the corners
 * of the group's ends 22px and the ones that meet a seam 8px, so tiles 4px apart in a `Tiles` read as one block. What
 * stands in a tile has no edge of its own: a line chosen in a sheet is a `PickRow`, a field is a `TextField` `inTile`.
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

/**
 * The name of what the page changes, as the first tile: written large in the tile itself, with no edge of its own, and
 * named by `label` for a reader. `mark` stands before it (a plan's mark, which is pressed to make it 함).
 */
export function TitleTile({
  label,
  value,
  maxLength,
  onValueChange,
  mark,
}: {
  readonly label: string;
  readonly value: string;
  readonly maxLength: number;
  readonly onValueChange: (value: string) => void;
  readonly mark?: ReactNode;
}) {
  return (
    <Tile className="flex items-center">
      {mark}
      <Input
        aria-label={label}
        autoComplete="off"
        value={value}
        maxLength={maxLength}
        onChange={(event) => onValueChange(event.target.value)}
        className={cx(
          "h-14 min-h-0 min-w-0 flex-1 rounded-none border-0 bg-transparent p-0 pr-4 text-title font-bold shadow-none focus-visible:border-0 focus-visible:ring-0 md:text-xl",
          mark === undefined && "pl-4",
        )}
      />
    </Tile>
  );
}
