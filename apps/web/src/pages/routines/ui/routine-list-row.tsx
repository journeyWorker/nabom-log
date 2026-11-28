import type { RoutineState } from "@nabom/domain";
import { daysLabel, plannedDays, RoutineDot } from "~/entities/routine/index.ts";
import { m } from "~/shared/i18n/index.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";
import { openerProps } from "~/shared/lib/opener-focus.ts";
import { ListRow, MoveButtons } from "~/shared/ui/index.ts";
import { MotionRow } from "~/shared/ui/motion/index.ts";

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
 * One routine of the list: its sticker color, its name and weekdays (a press opens it to change), this week's stickers,
 * and the two moves of its place. The top routine has no 위로 and the bottom one no 아래로; their place stays so the rows
 * line up. A move slides the two rows into each other's place.
 */
export function RoutineListRow({
  routine,
  week,
  first,
  last,
  onOpen,
  onUp,
  onDown,
}: {
  readonly routine: RoutineState;
  readonly week: ReadonlyArray<WeekMark>;
  readonly first: boolean;
  readonly last: boolean;
  readonly onOpen: () => void;
  readonly onUp: () => void;
  readonly onDown: () => void;
}) {
  return (
    <MotionRow className="flex items-center border-b border-border">
      <ListRow
        {...openerProps(routine.id)}
        aria-label={m.routine_open_routine({ name: routine.name })}
        onClick={onOpen}
        className="min-w-0 flex-1"
        leading={<RoutineDot color={routine.color} className="size-sticker" />}
        title={routine.name}
        subtitle={daysLabel(plannedDays(routine))}
        trailing={<WeekMarks marks={week} color={routine.color} />}
      />
      <MoveButtons
        first={first}
        last={last}
        upLabel={m.routine_up({ name: routine.name })}
        downLabel={m.routine_down({ name: routine.name })}
        onUp={onUp}
        onDown={onDown}
      />
    </MotionRow>
  );
}
