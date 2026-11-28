import { createFileRoute } from "@tanstack/react-router";
import { todayOf } from "~/shared/lib/dates.ts";
import { DayPage } from "~/pages/calendar/index.ts";

/** The day tab's first screen: today. */
export const Route = createFileRoute("/_app/day/")({
  component: function TodayRoute() {
    return <DayPage date={todayOf()} />;
  },
});
