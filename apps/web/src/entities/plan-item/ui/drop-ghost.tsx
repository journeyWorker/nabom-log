import { useEffect, useRef } from "react";
import { m } from "~/shared/i18n/index.ts";
import { formatClock } from "~/shared/lib/clock.ts";
import { cx } from "~/shared/lib/classes/index.ts";
import { monotonicMillis } from "~/shared/runtime/index.ts";
import { Pressable } from "~/shared/ui/index.ts";
import { Collapse, DURATIONS } from "~/shared/ui/motion/index.ts";
import { lengthPx, toPx, toTime } from "../model/day-axis.ts";

/**
 * The outline a row carried over the axis would stand in, with the time it would be put at. A place that has a plan over
 * it already (`busy`) is drawn in the warning colour and says so: the row would stand beside it.
 */
export function DropGhost({
  start,
  end,
  busy,
  z,
}: {
  readonly start: number;
  readonly end: number;
  readonly busy: boolean;
  readonly z: "z-20" | "z-30";
}) {
  const time = formatClock(toTime(start));
  return (
    <div
      data-slot="drop-ghost"
      data-busy={busy ? "" : undefined}
      style={{ top: toPx(start) + 2, height: lengthPx(end - start) - 4 }}
      className={cx(
        "absolute inset-x-0 flex items-start rounded-surface border-2 border-dashed bg-background/60 px-3 pt-1 text-caption font-bold",
        z,
        busy ? "border-warning-mark text-warning-foreground" : "border-selected-outline",
      )}
    >
      <span className="tabular">
        {busy ? m.plan_drop_busy({ time }) : m.plan_drop_at({ time })}
      </span>
    </div>
  );
}

/**
 * The place at the end of the day's rows a carried row would stand in when it is let go on the day with no time (the day as
 * its list, or the band over the axis): the outline of the hours' places, in the flow of the rows, saying `끝에 놓기`. It
 * gives its height to what is below as it comes (the carry is the person's: D40, 200ms) and gives it back as it goes.
 * With a to-do in hand (`onPlace`) it is the place to press, as a free hour of the axis is: a button of the same outline.
 * Its room is where the rows end, but a list longer than the screen has its end out of sight: it is then held at the foot
 * of what is seen (`sticky`, nothing is moved by it), so the place of the row is in sight whatever the length, and it is
 * where it belongs once the end is scrolled to.
 *
 * When the end of the rows is in sight as it opens but the room under them is less than its height (with the line of a
 * to-do in hand opening at the foot of the day too), held at the foot it would lie over the last row (C-5 of the design
 * review of 2026.12.02-3). The day is then scrolled on with it as it opens, by as much as it would cover, so it stands
 * after the last row and both are seen: one move of 200ms, the person's (D40).
 */
export function EndGhost({
  show,
  onPlace,
}: {
  readonly show: boolean;
  /** A to-do is in hand: pressing the place puts it at the end. */
  readonly onPlace?: (() => void) | undefined;
}) {
  /* where the place stands in the flow (the end of the rows), and the place held at the foot */
  const end = useRef<HTMLDivElement>(null);
  const held = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const mark = end.current;
    const place = held.current;
    const scroller = mark?.closest<HTMLElement>("[data-slot=day-scroll]");
    if (!show || mark === null || place === null || scroller === null || scroller === undefined)
      return undefined;
    if (mark.getBoundingClientRect().top > scroller.getBoundingClientRect().bottom)
      return undefined;
    const until = monotonicMillis() + DURATIONS.base * 1000 + 100;
    let frame = 0;
    const keep = (): void => {
      const over = mark.getBoundingClientRect().top - place.getBoundingClientRect().top;
      if (over > 0.5) scroller.scrollTop += over;
      if (monotonicMillis() < until) frame = requestAnimationFrame(keep);
    };
    keep();
    return () => cancelAnimationFrame(frame);
  }, [show]);
  const look =
    "mt-1 flex min-h-row items-center rounded-surface border-2 border-dashed border-selected-outline bg-background px-3 text-caption font-bold";
  return (
    <>
      <div ref={end} aria-hidden />
      <div ref={held} className="sticky bottom-2 z-30">
        <Collapse show={show} duration="base">
          {onPlace === undefined ? (
            <div data-slot="drop-end" className={look}>
              {m.plan_drop_end()}
            </div>
          ) : (
            <Pressable
              data-slot="drop-end"
              onClick={onPlace}
              className={cx(look, "w-full text-left")}
            >
              {m.plan_drop_end()}
            </Pressable>
          )}
        </Collapse>
      </div>
    </>
  );
}
