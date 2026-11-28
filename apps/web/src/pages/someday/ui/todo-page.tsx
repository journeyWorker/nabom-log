import { useNavigate, type NavigateOptions } from "@tanstack/react-router";
import { m } from "~/shared/i18n/index.ts";
import { useRememberOpener, useRestoreOpener } from "~/shared/lib/opener-focus.ts";
import { AppBar, Columns } from "~/shared/ui/index.ts";
import type { Pane } from "../model/pane.ts";
import { ROUTINE_ADD_OPENER } from "./routine-group.tsx";
import { TodoList, WRITE_EVENT_OPENER, WRITE_SCHEDULE_OPENER } from "./todo-list.tsx";
import { TodoPane } from "./todo-pane.tsx";

/**
 * The 할 일 tab: what is written before it has a day. The list is the main column (the two ways to write a plan with a
 * day, the 이벤트, 언젠가 and 루틴 groups); what a press opens (a to-do, a routine's settings, the form that adds a routine)
 * is the column at the right from 600px and the whole screen under it. The column at the right is there whether or not
 * something is open: it is the place a to-do is put on a day from (it holds nothing yet). The list is drawn here, once, so
 * the line being written, how far it was scrolled and what is open are the same elements through a fold and an unfold.
 */
export function TodoPage({ pane }: { readonly pane: Pane | undefined }) {
  const navigate = useNavigate();
  const remember = useRememberOpener();
  useRestoreOpener();

  /* what opens is a page of its own: what opened it is named first, so the focus is back on it when it is left; another opened while one is open takes its place, so the way back is the list */
  const open = (to: NavigateOptions, opener: string): void => {
    remember(opener);
    void navigate(pane === undefined ? to : { ...to, replace: true });
  };

  return (
    <Columns
      sideOpen={pane !== undefined}
      side={pane === undefined ? <div data-slot="side-place" /> : <TodoPane pane={pane} />}
    >
      <main aria-label={m.common_tab_todo()} className="flex flex-1 flex-col">
        <AppBar title={m.common_tab_todo()} />
        <TodoList
          selection={{
            ...(pane?.kind === "todo" ? { todo: pane.id } : {}),
            ...(pane?.kind === "routine" ? { routine: pane.id } : {}),
          }}
          onOpenTodo={(id) => open({ to: "/someday/$id", params: { id } }, id)}
          onOpenEvent={(id, date) =>
            void navigate({ to: "/day/$date/items/$id", params: { date, id } })
          }
          onOpenRoutine={(id) => open({ to: "/someday/routines/$id", params: { id } }, id)}
          onAddRoutine={() => open({ to: "/someday/routines/new" }, ROUTINE_ADD_OPENER)}
          onWrite={(kind) =>
            open(
              { to: kind === "schedule" ? "/someday/write/schedule" : "/someday/write/event" },
              kind === "schedule" ? WRITE_SCHEDULE_OPENER : WRITE_EVENT_OPENER,
            )
          }
        />
      </main>
    </Columns>
  );
}
