import { createFileRoute } from "@tanstack/react-router";
import { isLocalDate, isYearMonth } from "~/shared/lib/dates.ts";
import { CalendarPage } from "~/pages/calendar/index.ts";

/**
 * The month is in the address (`?m=2026-11`) and, from 600px, the day the column beside the calendar shows (`?d=2026-11-26`);
 * what does not read as one is dropped (this month, today).
 */
export const Route = createFileRoute("/_app/calendar")({
  validateSearch: (search: Record<string, unknown>): { m?: string; d?: string } => {
    const m = typeof search["m"] === "string" && isYearMonth(search["m"]) ? search["m"] : undefined;
    const d = typeof search["d"] === "string" && isLocalDate(search["d"]) ? search["d"] : undefined;
    return { ...(m === undefined ? {} : { m }), ...(d === undefined ? {} : { d }) };
  },
  component: CalendarPage,
});
