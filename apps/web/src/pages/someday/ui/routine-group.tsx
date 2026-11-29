import { daysLabel, plannedDays, RoutineDot, useRoutines } from "~/entities/routine/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { openerProps } from "~/shared/lib/opener-focus.ts";
import { IconPlus } from "~/shared/ui/art/index.ts";
import { AddLine, Button, ListRow } from "~/shared/ui/index.ts";
import { ReadFailedTile, WaitingTiles } from "./read-tiles.tsx";
import { TILE, TileGroup } from "./tile-group.tsx";

/** What names `루틴 추가` for the focus to come back to when the page it opens is left. */
export const ROUTINE_ADD_OPENER = "routine-add";

/**
 * The 루틴 group (D56): a tile for each routine in the person's order, with its sticker color, its name and its
 * weekdays; a press opens the routine's settings (the same screen as 루틴 관리's). `루틴 추가` is at the end of the
 * group's name and opens the screen that adds one.
 */
export function RoutineGroup({
  selected,
  onOpen,
  onAdd,
  onAddNamed,
}: {
  readonly selected: string | undefined;
  readonly onOpen: (id: string) => void;
  readonly onAdd: () => void;
  /** A name typed on the group's last line: the form that adds a routine opens with it. */
  readonly onAddNamed: (name: string) => void;
}) {
  const { routines, status, refetch } = useRoutines();
  const listed = routines.filter((routine) => routine.archivedFrom === undefined);
  return (
    <TileGroup
      title={m.someday_routines_title()}
      action={
        <Button
          {...openerProps(ROUTINE_ADD_OPENER)}
          variant="ghost"
          size="touch"
          className="-mr-3 px-3 text-label text-foreground"
          onClick={onAdd}
        >
          <IconPlus size={20} />
          {m.routine_add()}
        </Button>
      }
    >
      {status === "pending" && <WaitingTiles />}
      {status === "error" && (
        <ReadFailedTile message={m.someday_routines_load()} onRetry={refetch} />
      )}
      {listed.map((routine) => (
        <li
          key={routine.id}
          className={`${TILE} ${selected === routine.id ? "selected-mark" : "bg-tile"}`}
        >
          <ListRow
            {...openerProps(routine.id)}
            aria-label={m.routine_open_routine({ name: routine.name })}
            onClick={() => onOpen(routine.id)}
            leading={<RoutineDot color={routine.color} className="size-sticker" />}
            title={routine.name}
            subtitle={daysLabel(plannedDays(routine))}
          />
        </li>
      ))}
      {status === "success" && (
        <AddLine
          className={`${TILE} bg-tile`}
          label={m.someday_routine_line()}
          rows={listed.length}
          onAdd={(name) => {
            onAddNamed(name);
            return true;
          }}
        />
      )}
    </TileGroup>
  );
}
