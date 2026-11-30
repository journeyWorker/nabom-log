import { m } from "~/shared/i18n/index.ts";
import { formatClock } from "~/shared/lib/clock.ts";
import { cx } from "~/shared/lib/classes/index.ts";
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
