import type { RoutineState } from "@nabom/domain";
import { plannedDays, RoutineDot } from "~/entities/routine/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { openerProps } from "~/shared/lib/opener-focus.ts";
import { ListRow, MoveButtons } from "~/shared/ui/index.ts";
import { MotionRow } from "~/shared/ui/motion/index.ts";
import { daysLabel } from "../model/days-label.ts";

/**
 * One routine of the list: its sticker color, its name and weekdays (a press opens it to change), and the two moves of
 * its place. The top routine has no 위로 and the bottom one no 아래로; their place stays so the rows line up. A move
 * slides the two rows into each other's place.
 */
export function RoutineListRow({
  routine,
  first,
  last,
  onOpen,
  onUp,
  onDown,
}: {
  readonly routine: RoutineState;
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
