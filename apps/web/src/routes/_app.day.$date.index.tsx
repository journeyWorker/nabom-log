import { createFileRoute, notFound } from "@tanstack/react-router";
import { isLocalDate } from "~/shared/lib/dates.ts";
import { DayPage } from "~/pages/calendar/index.ts";

/** One day, at the address of the day: the same screen from the calendar, from a card of the album and from a link. */
export const Route = createFileRoute("/_app/day/$date/")({
  beforeLoad: ({ params }) => {
    if (!isLocalDate(params.date)) throw notFound();
  },
  component: function DayRoute() {
    const { date } = Route.useParams();
    return <DayPage date={date} />;
  },
});
