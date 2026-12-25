import { createFileRoute, Outlet, useRouterState } from "@tanstack/react-router";
import { paneOf, TodoPage } from "~/pages/someday/index.ts";

/**
 * The 할 일 tab: one screen for `/someday` and for what opens beside the list (`/someday/$id` a to-do,
 * `/someday/routines/$id` and `/someday/routines/new` a routine's settings and the form that adds one: in the column at
 * the right from 600px, over the list under that). The list is drawn here, once, so the line being written, how far it
 * was scrolled and what is open are the same elements whichever address is open; the routes under it hold what the
 * address means. `/someday/write/schedule` and `/someday/write/event` are pages of their own over the list.
 */
export const Route = createFileRoute("/_app/someday")({
  component: function TodoRoute() {
    /* the address that is drawn, not the one the app is on its way to: a page let go before the move draws the next one would leave the list as the picture the move goes from */
    const pathname = useRouterState({
      select: (state) => state.matches.at(-1)?.pathname ?? "/someday",
    });
    return (
      <>
        <TodoPage pane={paneOf(pathname)} />
        <Outlet />
      </>
    );
  },
});
