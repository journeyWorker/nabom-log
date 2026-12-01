import type { RoutineState } from "@nabom/domain";
import { daysLabel, plannedDays, RoutineDot } from "~/entities/routine/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { openerProps } from "~/shared/lib/opener-focus.ts";
import { Item } from "~/shared/ui/index.ts";

/**
 * What a routine's row of the list shows between its handle and its end: its sticker color, its name and its weekdays
 * (a press opens it to change). Its place is moved by the list (`ReorderList`). The list is for finding a routine and
 * changing it: the week's stickers are the day's line and the calendar's, and the row draws no dots of its own.
 */
export function RoutineListRow({
  routine,
  onOpen,
}: {
  readonly routine: RoutineState;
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
    />
  );
}
