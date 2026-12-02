import type { Category } from "~/shared/api/index.ts";
import { cx } from "~/shared/lib/classes/index.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";
import type { Band } from "../model/bands.ts";

/** A band is its category's sticker colour, the same five as the stickers and the routines' dots. */
const FILL: Readonly<Record<Category, string>> = {
  todo: "bg-kind-todo-mark",
  appointment: "bg-kind-appointment-mark",
  anniversary: "bg-kind-anniversary-mark",
  important: "bg-kind-important-mark",
  fixed: "bg-kind-fixed-mark",
};

/**
 * The lanes of bands on one day's cell: a line of 6px for each lane of its week (the same height on every cell of
 * the week, so the places under them are on the same line; `lanesOn`), and in it the segment of the band that is on this day. A
 * segment runs to the edges of the cell (over its padding and its rule) so the cells of a band are one line; it is
 * rounded where the plan begins and where it ends, and flat where it goes on over the end of a week.
 */
export function CellBands({
  day,
  bands,
  lanes,
}: {
  readonly day: LocalDate;
  readonly bands: ReadonlyArray<Band>;
  readonly lanes: number;
}) {
  return (
    <span
      aria-hidden
      data-slot="cell-bands"
      className="flex w-[calc(100%+3px)] flex-col gap-0.5 self-stretch"
    >
      {Array.from({ length: lanes }, (_, lane) => {
        const band = bands.find((each) => each.lane === lane);
        const starts = band?.from === day;
        const ends = band?.to === day;
        return (
          <span
            key={lane}
            className={cx(
              "h-1.5",
              band !== undefined && FILL[band.category],
              band?.done === true && "opacity-50",
              starts ? "ml-0 rounded-l-full" : "-ml-0.5",
              ends ? "mr-[3px] rounded-r-full" : "-mr-0",
            )}
          />
        );
      })}
    </span>
  );
}
