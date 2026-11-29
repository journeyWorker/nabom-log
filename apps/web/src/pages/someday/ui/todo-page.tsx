import { useNavigate, useSearch, type NavigateOptions } from "@tanstack/react-router";
import { useState } from "react";
import { placeAddress } from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { todayOf, type LocalDate } from "~/shared/lib/dates.ts";
import { useRememberOpener, useRestoreOpener } from "~/shared/lib/opener-focus.ts";
import { AppBar, Columns } from "~/shared/ui/index.ts";
import type { Pane } from "../model/pane.ts";
import { useCarry } from "../model/use-carry.ts";
import { CarriedRow } from "./carried-row.tsx";
import { PlacePane } from "./place-pane.tsx";
import { ROUTINE_ADD_OPENER, RoutineGroup } from "./routine-group.tsx";
import { TodoList, WRITE_EVENT_OPENER, WRITE_SCHEDULE_OPENER } from "./todo-list.tsx";
import { TodoPane } from "./todo-pane.tsx";

/** What the place screen holds, from the address (`/someday/place?ids=…&p=…&d=…`): the to-dos in order, the plan they hang on and the day it opens on. */
const heldOf = (search: { ids?: string; p?: string; d?: string; from?: string }) => ({
  ids: (search.ids ?? "").split(",").filter((id) => id !== ""),
  parent: search.p,
  day: search.d,
  from: search.from,
});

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
  const search = useSearch({ strict: false }) as {
    ids?: string;
    p?: string;
    d?: string;
    from?: string;
  };
  const held = pane?.kind === "place" ? heldOf(search) : heldOf({});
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
  const open = (to: NavigateOptions, opener: string): void => {
    remember(opener);
    void navigate(pane === undefined ? to : { ...to, replace: true });
  };
  const place = (id: string): void =>
    void navigate({ ...placeAddress([id]), ...(pane === undefined ? {} : { replace: true }) });

  const routines = (
    <RoutineGroup
      selected={pane?.kind === "routine" ? pane.id : undefined}
      onOpen={(id) => open({ to: "/someday/routines/$id", params: { id } }, id)}
      onAdd={() => open({ to: "/someday/routines/new" }, ROUTINE_ADD_OPENER)}
      onAddNamed={(name) =>
        open({ to: "/someday/routines/new", search: { name } }, ROUTINE_ADD_OPENER)
      }
    />
  );
  const placing = pane?.kind === "place";
  return (
    <Columns
      from="expanded"
      sideOpen={placing ? held.ids.length > 0 : pane !== undefined}
      side={
        pane === undefined || pane.kind === "place" ? (
          <PlacePane
            ids={held.ids}
            parent={held.parent}
            from={held.from}
            day={chosen}
            ghost={carry.ghost}
            onDay={setChosen}
          />
        ) : (
          <TodoPane pane={pane} />
        )
      }
    >
      <main aria-label={m.common_tab_todo()} className="flex flex-1 flex-col">
        <AppBar title={m.common_tab_todo()} />
        <TodoList
          selected={pane?.kind === "todo" ? pane.id : undefined}
          held={held.ids}
          routines={routines}
          onOpenTodo={(id) => open({ to: "/someday/$id", params: { id } }, id)}
          onOpenEvent={(id, date) =>
            void navigate(
              id === undefined
                ? { to: "/day/$date", params: { date } }
                : { to: "/day/$date/items/$id", params: { date, id } },
            )
          }
          onWrite={(kind, title) =>
            open(
              {
                to: kind === "schedule" ? "/someday/write/schedule" : "/someday/write/event",
                ...(title === undefined ? {} : { search: { title } }),
              },
              kind === "schedule" ? WRITE_SCHEDULE_OPENER : WRITE_EVENT_OPENER,
            )
          }
          onPlace={place}
          drag={{
            grip: carry.grip,
            body: carry.body,
            carriedId: carry.floating?.item.id,
          }}
        />
      </main>
      {carry.floating !== undefined && (
        <CarriedRow title={carry.floating.item.title} point={carry.floating.point} />
      )}
    </Columns>
  );
}
