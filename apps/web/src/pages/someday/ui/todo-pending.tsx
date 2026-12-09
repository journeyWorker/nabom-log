import { UPCOMING_ROWS } from "~/features/upcoming-days/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { IconPlus } from "~/shared/ui/art/index.ts";
import { AppBar, Button, Columns } from "~/shared/ui/index.ts";
import { WaitingTiles } from "./read-tiles.tsx";
import { TileGroup } from "./tile-group.tsx";

/** The list of the 할 일 tab: its room at the sides and between its groups. */
export const TODO_LIST_FRAME = "flex flex-col gap-group px-margin pt-2 pb-6";

/**
 * The 할 일 tab's own paper while the app opens on it: its head, `일정 적기` and the 다가오는 날 group with the places
 * of its lines, as the list draws them before the group is read (`TodoList`), so what comes is the same frame filled
 * in. The groups under it come once it is read, as on the list. Nothing here is pressed.
 */
export function TodoPending() {
  return (
    <Columns from="expanded" side={<div aria-hidden className="flex-1" />}>
      <main aria-busy aria-label={m.common_tab_todo()} className="flex flex-1 flex-col">
        <AppBar title={m.common_tab_todo()} />
        <div className={TODO_LIST_FRAME}>
          <div aria-hidden inert className="flex flex-wrap gap-2">
            <Button variant="outline" size="touch" tabIndex={-1}>
              <IconPlus size={20} />
              {m.someday_write_schedule()}
            </Button>
          </div>
          <TileGroup title={m.someday_events_title()}>
            <WaitingTiles rows={UPCOMING_ROWS} described withAddLine />
          </TileGroup>
        </div>
      </main>
    </Columns>
  );
}
