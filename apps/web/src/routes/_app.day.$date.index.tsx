import { createFileRoute, notFound } from "@tanstack/react-router";
import { isLocalDate } from "~/shared/lib/dates.ts";

/** One day, at the address of the day: the same screen from the calendar, from a card of the album and from a link. The day is drawn by `/day`. */
export const Route = createFileRoute("/_app/day/$date/")({
  beforeLoad: ({ params }) => {
    if (!isLocalDate(params.date)) throw notFound();
  },
});
