import type { RoutineState } from "@nabom/domain";
import { RoutineDot } from "./routine-sticker.tsx";
import { m } from "~/shared/i18n/index.ts";
import { formatFullDate, type LocalDate } from "~/shared/lib/dates.ts";
import { BottomSheet, DrawerTitle, ListRow } from "~/shared/ui/index.ts";

/**
 * The routines that have no occurrence on a day, to stick one as 더 해냄: a plain list, the routine is the choice and the
 * press is the act (no second confirm).
 */
export function MoreSheet({
  open,
  date,
  routines,
  onClose,
  onChoose,
}: {
  readonly open: boolean;
  readonly date: LocalDate;
  readonly routines: ReadonlyArray<RoutineState>;
  readonly onClose: () => void;
  readonly onChoose: (routine: RoutineState) => void;
}) {
  return (
    <BottomSheet open={open} onOpenChange={(next) => !next && onClose()}>
      <div className="flex flex-col gap-2">
        <div className="flex flex-col">
          <DrawerTitle className="text-title font-bold">{m.routine_more_title()}</DrawerTitle>
          <p className="text-label text-muted-foreground">{formatFullDate(date)}</p>
        </div>
        <ul className="flex flex-col">
          {routines.map((routine) => (
            <li key={routine.id} className="border-b border-border last:border-b-0">
              <ListRow
                onClick={() => onChoose(routine)}
                leading={<RoutineDot color={routine.color} size={28} />}
                title={routine.name}
              />
            </li>
          ))}
        </ul>
      </div>
    </BottomSheet>
  );
}
