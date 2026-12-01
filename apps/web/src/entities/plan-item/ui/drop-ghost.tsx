import { m } from "~/shared/i18n/index.ts";
import { formatClock } from "~/shared/lib/clock.ts";
import { cx } from "~/shared/lib/classes/index.ts";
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
 */
export function EndGhost({
  show,
  onPlace,
}: {
  readonly show: boolean;
  /** A to-do is in hand: pressing the place puts it at the end. */
  readonly onPlace?: (() => void) | undefined;
}) {
  const look =
    "mt-1 flex min-h-row items-center rounded-surface border-2 border-dashed border-selected-outline bg-background px-3 text-caption font-bold";
  return (
    <div className="sticky bottom-2 z-10">
      <Collapse show={show} opens={DURATIONS.base} closes={DURATIONS.base}>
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
  );
}
