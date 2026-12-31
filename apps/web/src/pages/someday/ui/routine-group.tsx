import { Fade } from "~/shared/ui/motion/index.ts";
import { NAME_MAX } from "@nabom/domain";
import { Match } from "effect";
import { useLineDraft } from "~/shared/outbox/index.ts";
import {
  daysLabel,
  plannedDays,
  RoutineDot,
  useRoutineActions,
  useRoutines,
} from "~/entities/routine/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { openerProps } from "~/shared/lib/opener-focus.ts";
import { AddLine, Item, ReorderList } from "~/shared/ui/index.ts";
import { ReadFailedTile, WaitingTiles } from "./read-tiles.tsx";
import { TILE, TILE_ROWS, TileGroup } from "./tile-group.tsx";

/**
 * The 루틴 group (D56): a tile for each routine in the person's order, with its sticker color, its name and its
 * weekdays; a press opens the routine's settings (the same screen as 루틴 관리's). A line is carried by its handle to
 * another place, the one order of the routines that 루틴 관리 and the day's routine line show too (D100). The group's last line, `루틴 적기`,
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
  const actions = useRoutineActions();
  const writing = useLineDraft("someday:routines");
  const listed = routines.filter((routine) => routine.archivedFrom === undefined);
  return (
    <TileGroup title={m.someday_routines_title()}>
      <Fade face={status} fit>
        {/* the group is the last of the list: the number of its places moves nothing under it */}
        {Match.value(status).pipe(
          Match.when("pending", () => <WaitingTiles rows={2} described withAddLine />),
          Match.when("error", () => (
            <ReadFailedTile message={m.someday_routines_load()} onRetry={refetch} />
          )),
          Match.when("success", () => (
            <>
              <ReorderList
                items={listed}
                keyOf={(routine) => routine.id}
                nameOf={(routine) => routine.name}
                onReorder={(order) => actions.reorder(order)}
                className={TILE_ROWS}
                rowClassName={(routine) =>
                  `bg-card ${TILE} ${selected === routine.id ? "selected-mark" : ""}`
                }
              >
                {(routine) => (
                  <Item
                    {...openerProps(routine.id)}
                    aria-label={m.routine_open_routine({ name: routine.name })}
                    onClick={() => onOpen(routine.id)}
                    className="min-w-0 flex-1"
                    media={<RoutineDot color={routine.color} className="size-sticker" />}
                    title={routine.name}
                    description={daysLabel(plannedDays(routine))}
                  />
                )}
              </ReorderList>
              <ul className={TILE_ROWS}>
                <AddLine
                  className={TILE}
                  label={m.someday_routine_line()}
                  draft={writing}
                  rows={listed.length}
                  maxLength={NAME_MAX}
                  onAdd={(name) => {
                    onAddNamed(name);
                    return true;
                  }}
                />
              </ul>
            </>
          )),
          Match.exhaustive,
        )}
      </Fade>
    </TileGroup>
  );
}
