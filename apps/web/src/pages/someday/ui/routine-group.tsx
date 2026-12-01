import { NAME_MAX } from "@nabom/domain";
import { daysLabel, plannedDays, RoutineDot, useRoutines } from "~/entities/routine/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { openerProps } from "~/shared/lib/opener-focus.ts";
import { AddLine, Item } from "~/shared/ui/index.ts";
import { ReadFailedTile, WaitingTiles } from "./read-tiles.tsx";
import { TILE, TileGroup } from "./tile-group.tsx";

/**
 * The 루틴 group (D56): a tile for each routine in the person's order, with its sticker color, its name and its
 * weekdays; a press opens the routine's settings (the same screen as 루틴 관리's). The group's last line, `루틴 적기`,
 * is the one way to add one: the name typed there (as long as a routine's name can be) opens the screen that adds it.
 */
export function RoutineGroup({
  selected,
  onOpen,
  onAddNamed,
}: {
  readonly selected: string | undefined;
  readonly onOpen: (id: string) => void;
  /** A name typed on the group's last line: the form that adds a routine opens with it. */
  readonly onAddNamed: (name: string) => void;
}) {
  const { routines, status, refetch } = useRoutines();
  const listed = routines.filter((routine) => routine.archivedFrom === undefined);
  return (
    <TileGroup title={m.someday_routines_title()}>
      {/* the group is the last of the list: the number of its places moves nothing under it */}
      {status === "pending" && <WaitingTiles rows={2} described withAddLine />}
      {status === "error" && (
        <ReadFailedTile message={m.someday_routines_load()} onRetry={refetch} />
      )}
      {listed.map((routine) => (
        <li
          key={routine.id}
          className={`${TILE} ${selected === routine.id ? "selected-mark" : ""}`}
        >
          <Item
            {...openerProps(routine.id)}
            aria-label={m.routine_open_routine({ name: routine.name })}
            onClick={() => onOpen(routine.id)}
            media={<RoutineDot color={routine.color} className="size-sticker" />}
            title={routine.name}
            description={daysLabel(plannedDays(routine))}
          />
        </li>
      ))}
      {status === "success" && (
        <AddLine
          className={TILE}
          label={m.someday_routine_line()}
          rows={listed.length}
          maxLength={NAME_MAX}
          onAdd={(name) => {
            onAddNamed(name);
            return true;
          }}
        />
      )}
    </TileGroup>
  );
}
