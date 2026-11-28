import { createFileRoute, notFound } from "@tanstack/react-router";
import { isLocalDate } from "~/shared/lib/dates.ts";

/**
 * One row of a day: a plan's id, or the id of the rule whose occurrence on that day it is. The address of a row is the
 * day and what names it, so it opens again from a reload and from a link. Its page is drawn by the day (`/day`).
 */
export const Route = createFileRoute("/_app/day/$date/items/$id")({
  beforeLoad: ({ params }) => {
    if (!isLocalDate(params.date)) throw notFound();
  },
});
