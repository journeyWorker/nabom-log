import { createFileRoute } from "@tanstack/react-router";
import { isYearMonth } from "~/shared/lib/dates.ts";
import { CalendarPage } from "~/pages/calendar/index.ts";

/** The month is in the address (`?m=2026-11`); what does not read as a month is dropped, and the month is this month. */
export const Route = createFileRoute("/_app/calendar")({
  validateSearch: (search: Record<string, unknown>): { m?: string } => {
    const m = typeof search["m"] === "string" && isYearMonth(search["m"]) ? search["m"] : undefined;
    return m === undefined ? {} : { m };
  },
  component: CalendarPage,
});
