import { createFileRoute } from "@tanstack/react-router";
import { isLocalDate, isYearMonth } from "~/shared/lib/dates.ts";
import { CalendarPage } from "~/pages/calendar/index.ts";

/**
 * The month is in the address (`?m=2026-11`) and, from 600px, the day the column beside the calendar shows (`?d=2026-11-26`)
 * and the plan of that day that is open there (`?e=<id>`: it takes the day's place in the column, and under 600px it is the
 * whole screen); what does not read as one is dropped (this month, today, none).
 */
export const Route = createFileRoute("/_app/calendar")({
  validateSearch: (search: Record<string, unknown>): { m?: string; d?: string; e?: string } => {
    const m = typeof search["m"] === "string" && isYearMonth(search["m"]) ? search["m"] : undefined;
    const d = typeof search["d"] === "string" && isLocalDate(search["d"]) ? search["d"] : undefined;
    const e = typeof search["e"] === "string" && search["e"] !== "" ? search["e"] : undefined;
    return {
      ...(m === undefined ? {} : { m }),
      ...(d === undefined ? {} : { d }),
      ...(d === undefined || e === undefined ? {} : { e }),
    };
  },
  component: CalendarPage,
});
