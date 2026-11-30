import type { RoutineState } from "@nabom/domain";
import { daysLabel, plannedDays, RoutineDot } from "~/entities/routine/index.ts";
import { m } from "~/shared/i18n/index.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";
import { openerProps } from "~/shared/lib/opener-focus.ts";
import { Item } from "~/shared/ui/index.ts";

/** One day of this week for a routine: whether it falls on the day, and whether its sticker is on it. */
export interface WeekMark {
  readonly day: LocalDate;
  readonly planned: boolean;
  readonly stuck: boolean;
}

/** This week's seven days of one routine: a sticker where it is stuck, a ring where it is still to be, a dot where it is not. */
function WeekMarks({
  marks,
  color,
}: {
  readonly marks: ReadonlyArray<WeekMark>;
  readonly color: RoutineState["color"];
}) {
  return (
    <span aria-hidden className="flex shrink-0 items-center gap-1">
      {marks.map(({ day, planned, stuck }) =>
        stuck ? (
          <RoutineDot key={day} color={color} size={12} />
        ) : (
          <span
            key={day}
            className={
              planned
                ? "size-3 rounded-full border-2 border-muted-foreground/60"
                : "size-3 rounded-full bg-border/60 scale-50"
            }
          />
        ),
      )}
    </span>
  );
}

/**
 * What a routine's row of the list shows between its handle and its end: its sticker color, its name and weekdays (a
 * press opens it to change) and this week's stickers. Its place is moved by the list (`ReorderList`).
 */
export function RoutineListRow({
  routine,
  week,
  onOpen,
}: {
  readonly routine: RoutineState;
  readonly week: ReadonlyArray<WeekMark>;
  readonly onOpen: () => void;
}) {
  return (
    <Item
      {...openerProps(routine.id)}
      aria-label={m.routine_open_routine({ name: routine.name })}
      onClick={onOpen}
      className="min-w-0 flex-1"
      media={<RoutineDot color={routine.color} className="size-sticker" />}
      title={routine.name}
      description={daysLabel(plannedDays(routine))}
      actions={<WeekMarks marks={week} color={routine.color} />}
    />
  );
}
