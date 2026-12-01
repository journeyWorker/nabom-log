import { useState, type HTMLAttributes } from "react";
import { KindCircle, useScheduleActions } from "~/entities/plan-item/index.ts";
import type { SomedayItem } from "../model/use-someday-items.ts";
import { m } from "~/shared/i18n/index.ts";
import { formatShort } from "~/shared/lib/dates.ts";
import { openerProps } from "~/shared/lib/opener-focus.ts";
import { useWindowClass } from "~/shared/lib/window/index.ts";

import { GripMark, Item, Pressable } from "~/shared/ui/index.ts";
import { MotionRow } from "~/shared/ui/motion/index.ts";
import { TILE } from "./tile-group.tsx";

/** The circle of a to-do not done yet: the pale face and the drawing of its kind, the same as an open line of the day. */
const MARK = 28;

/** What stands under the title in quiet letters: the day it was put off from, and the first line of its note. */
const noteOf = (item: SomedayItem): string | undefined => {
  const first = item.memo
    ?.split("\n")
    .find((line) => line.trim() !== "")
    ?.trim();
  const parts = [
    ...(item.from === undefined ? [] : [m.someday_from({ date: formatShort(item.from) })]),
    ...(first === undefined ? [] : [first]),
  ];
  return parts.length === 0 ? undefined : parts.join(" · ");
};

/**
 * One to-do with no day, a line of the group's card: the dotted circle (a press does it: the line stays where it is as a done line, with
 * its sticker, and the circle takes it back: D69), the title (opens the to-do's page; two lines at most, and the day it
 * was put off from in quiet letters under it), and `날짜에 놓기` at the end. A done line has no page, no handle and no
 * `날짜에 놓기`, and keeps the open line's height: the same title and the same quiet line.
 */
export function SomedayRow({
  item,
  selected,
  carried = false,
  drag,
  onChecked,
  onOpen,
  onPlace,
}: {
  readonly item: SomedayItem;
  readonly selected: boolean;
  /** The circle of an open line was pressed: the list keeps the line in its place as a done line, whatever its group. */
  readonly onChecked: (id: string) => void;
  /** The row is being carried onto the place column: it is dimmed where it stands. */
  readonly carried?: boolean;
  /** The props of the handle and of the body for carrying the row (from 600px). */
  readonly drag?: {
    readonly grip: HTMLAttributes<HTMLElement>;
    readonly body: HTMLAttributes<HTMLElement>;
  };
  readonly onOpen: () => void;
  readonly onPlace: () => void;
}) {
  const beside = useWindowClass().size === "expanded";
  const { checkSomeday, uncheckSomeday } = useScheduleActions();
  const { done } = item;
  const [checking, setChecking] = useState(false);
  const check = (): void => {
    if (checking) return;
    setChecking(true);
    if (!done) onChecked(item.id);
    /* a write the device could not keep leaves the line where it is, to be pressed again */
    void (done ? uncheckSomeday(item) : checkSomeday(item)).finally(() => setChecking(false));
  };
  return (
    <MotionRow className={`${TILE} ${selected ? "selected-mark" : ""}`}>
      <div className={`flex items-center ${carried ? "opacity-40" : ""}`}>
        {/* the handle a finger or a mouse carries the row by onto the place column, there only where the column is beside
            the list (from 600px); it is no button: the keyboard and a reader put the row with `날짜에 놓기` */}
        {drag !== undefined && beside && !done && (
          <span
            aria-hidden
            data-slot="row-grip"
            {...drag.grip}
            className="flex size-target shrink-0 cursor-grab touch-none items-center justify-center text-muted-foreground"
          >
            <GripMark />
          </span>
        )}
        <Pressable
          aria-label={(done ? m.day_row_done : m.day_row_open)({ title: item.title })}
          disabled={checking}
          onClick={check}
          className="group flex size-target shrink-0 items-center justify-center rounded-full focus-visible:ring-inset"
        >
          <span className="flex size-mark items-center justify-center transition-transform duration-75 ease-out group-active:scale-92 motion-reduce:transition-none">
            <KindCircle category={item.category} size={MARK} done={done} />
          </span>
        </Pressable>
        {done ? (
          /* the same two lines in the same boxes as the open line's (`Item`), so it does not get lower or higher when it is done: the lines under it stay where they are (D40) */
          <span className="flex min-h-row min-w-0 flex-1 items-center px-1 text-body text-muted-foreground">
            <span className="flex min-w-0 flex-1 flex-col py-2">
              <span className="line-clamp-2 break-words line-through">{item.title}</span>
              {noteOf(item) !== undefined && (
                <span className="tabular truncate text-caption">{noteOf(item)}</span>
              )}
            </span>
          </span>
        ) : (
          <>
            <Item
              {...openerProps(item.id)}
              {...drag?.body}
              aria-label={m.someday_detail({ title: item.title })}
              onClick={onOpen}
              className="min-w-0 flex-1 px-1"
              title={item.title}
              description={noteOf(item)}
            />
            {/* a 44px target holding a smaller pill: the tile face on the card, so it reads as a button and not as a second line */}
            <Pressable
              aria-label={m.someday_place({ title: item.title })}
              onClick={onPlace}
              className="group mr-1 flex shrink-0 items-center rounded-full px-1 focus-visible:ring-inset"
            >
              <span className="rounded-full bg-tile px-3 py-1.5 text-label font-medium text-foreground transition-transform duration-75 ease-out group-active:scale-95 motion-reduce:transition-none">
                {m.someday_promote()}
              </span>
            </Pressable>
          </>
        )}
      </div>
    </MotionRow>
  );
}
