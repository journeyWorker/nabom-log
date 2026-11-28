import { createFileRoute } from "@tanstack/react-router";
import { isYearMonth } from "~/shared/lib/dates.ts";
import { GrowthPage } from "~/pages/growth/index.ts";

/** The month is in the address (`?m=2026-11`) as on the calendar; what does not read as a month is dropped. */
export const Route = createFileRoute("/_app/growth")({
  validateSearch: (search: Record<string, unknown>): { m?: string } => {
    const m = typeof search["m"] === "string" && isYearMonth(search["m"]) ? search["m"] : undefined;
    return m === undefined ? {} : { m };
  },
  component: GrowthPage,
});
