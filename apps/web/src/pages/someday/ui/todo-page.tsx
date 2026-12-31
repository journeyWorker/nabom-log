import { useNavigate, useSearch, type NavigateOptions } from "@tanstack/react-router";
import { useState } from "react";
import { CarriedRow, placeAddress } from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { todayOf, type LocalDate } from "~/shared/lib/dates.ts";
import { openDayAnew } from "~/shared/lib/day-place.ts";
import { useRememberOpener, useRestoreOpener } from "~/shared/lib/opener-focus.ts";
import { AppBar, Columns } from "~/shared/ui/index.ts";
import type { Pane } from "../model/pane.ts";
import { useCarry } from "../model/use-carry.ts";
import { PlacePane } from "./place-pane.tsx";
import { RoutineGroup } from "./routine-group.tsx";
import { placeOpener } from "./someday-row.tsx";
import { TodoList, WRITE_SCHEDULE_OPENER } from "./todo-list.tsx";
import { TodoPane } from "./todo-pane.tsx";

/** What the place screen holds, from the address (`/someday/place?ids=…&p=…&d=…`): the to-dos in order, the plan they hang on and the day it opens on. */
const heldOf = (search: { ids?: string; p?: string; d?: string; from?: string | undefined }) => ({
  ids: (search.ids ?? "").split(",").filter((id) => id !== ""),
  parent: search.p,
  day: search.d,
  from: search.from,
});

/** What the open pane is to the tab. */
interface Shown {
  readonly placing: boolean;
  /** The page of the column at the right; the place screen stands there when there is none. */
  readonly page: Exclude<Pane, { readonly kind: "place" }> | undefined;
  /** The to-do or the routine that is open, marked in the list. */
  readonly todo?: string;
  readonly routine?: string;
}

const shownOf = (pane: Pane | undefined): Shown => {
  if (pane === undefined) return { placing: false, page: undefined };
  switch (pane.kind) {
    case "place":
      return { placing: true, page: undefined };
    case "todo":
      return { placing: false, page: pane, todo: pane.id };
    case "routine":
      return { placing: false, page: pane, routine: pane.id };
    case "routine-new":
      return { placing: false, page: pane };
  }
};

/**
 * The 할 일 tab: what is written before it has a day. The list is the main column (the two ways to write a plan with a
 * day, the 이벤트, 언젠가 and 루틴 groups); what a press opens (a to-do, a routine's settings, the form that adds a
 * routine) is the column at the right from 840px and the whole screen under it (D59: from 600 to 839px the tab is one column). The column at the right is there whether
 * or not something is open: it is the place a to-do is put on a day (the small month and the day's hours), and a row of the
 * list is carried onto it, or `날짜에 놓기` holds it there and a free hour is pressed. Under 840px `날짜에 놓기` opens the
 * same place as a screen of its own. The list is drawn here, once, so the line being written, how far it was scrolled and
 * what is open are the same elements through a fold and an unfold.
 */
export function TodoPage({ pane }: { readonly pane: Pane | undefined }) {
  const navigate = useNavigate();
  const remember = useRememberOpener();
  useRestoreOpener();
  const search = useSearch({ strict: false });
  const { placing, page, todo, routine } = shownOf(pane);
  const held = heldOf(placing ? search : {});
  /* the day the hours show: the address's at first (a rain notice names its day), and what is pressed on the month after that */
  const today = todayOf();
  const [chosen, setChosen] = useState<LocalDate>(
    held.day !== undefined && held.day >= today ? held.day : today,
  );
  const [seen, setSeen] = useState(held.day);
  if (seen !== held.day) {
    setSeen(held.day);
    if (held.day !== undefined && held.day >= today) setChosen(held.day);
  }
  const carry = useCarry({ day: chosen, onDay: setChosen });

  /* what opens is a page of its own: what opened it is named first, so the focus is back on it when it is left; another opened while one is open takes its place, so the way back is the list */
  const open = (to: NavigateOptions, opener?: string): void => {
    if (opener !== undefined) remember(opener);
    void navigate(pane === undefined ? to : { ...to, replace: true });
  };
  /* `날짜에 놓기` opens the place screen as `open` does a page: the focus is back on it when the place is left (×, Esc, ←) */
  const place = (id: string): void => open(placeAddress([id]), placeOpener(id));

  const routines = (
    <RoutineGroup
      selected={routine}
      onOpen={(id) => open({ to: "/someday/routines/$id", params: { id } }, id)}
      onAddNamed={(name) => open({ to: "/someday/routines/new", search: { name } })}
    />
  );
  return (
    <Columns
      from="expanded"
      sideOpen={placing ? held.ids.length > 0 : pane !== undefined}
      side={
        page === undefined ? (
          <PlacePane
            ids={held.ids}
            parent={held.parent}
            from={held.from}
            day={chosen}
            ghost={carry.ghost}
            overDay={carry.overDay}
            onDay={setChosen}
          />
        ) : (
          <TodoPane pane={page} />
        )
      }
    >
      <main aria-label={m.common_tab_todo()} className="flex flex-1 flex-col">
        <AppBar title={m.common_tab_todo()} />
        <TodoList
          selected={todo}
          held={held.ids}
          routines={routines}
          onOpenTodo={(id) => open({ to: "/someday/$id", params: { id } }, id)}
          onOpenEvent={(id, date) => {
            openDayAnew(date);
            void navigate(
              id === undefined
                ? { to: "/day/$date", params: { date } }
                : { to: "/day/$date/items/$id", params: { date, id } },
            );
          }}
          onWriteSchedule={() => open({ to: "/someday/write/schedule" }, WRITE_SCHEDULE_OPENER)}
          onWriteEvent={(title) => open({ to: "/someday/write/event", search: { title } })}
          onPlace={place}
          outside={carry.outside}
        />
      </main>
      {carry.floating !== undefined && (
        <CarriedRow title={carry.floating.item.title} point={carry.floating.point} />
      )}
    </Columns>
  );
}
