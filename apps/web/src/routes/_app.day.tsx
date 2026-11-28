import { createFileRoute, Outlet, useParams } from "@tanstack/react-router";
import { DayPage } from "~/pages/calendar/index.ts";
import { todayOf } from "~/shared/lib/dates.ts";

/**
 * The day tab: one screen for `/day` (today), `/day/$date` and `/day/$date/items/$id` (a row of that day, opened in the
 * column at the right of the day from 600px, over it under that). The day is drawn here, once, so the day, its axis, what
 * was typed in it and where it was scrolled are the same elements whichever of the three addresses is open; the routes
 * under it hold what the address means and draw nothing.
 */
export const Route = createFileRoute("/_app/day")({
  component: function DayRoute() {
    const { date, id } = useParams({ strict: false }) as { date?: string; id?: string };
    return (
      <>
        <DayPage date={date ?? todayOf()} selected={id} />
        <Outlet />
      </>
    );
  },
});
