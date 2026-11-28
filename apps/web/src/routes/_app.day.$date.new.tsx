import { createFileRoute, notFound } from "@tanstack/react-router";
import { ScheduleFormPage } from "~/pages/calendar/index.ts";
import { isLocalDate } from "~/shared/lib/dates.ts";

/** A plan to add on a day: the page of 일정 추가 (and 매월 반복), at the address of the day it is added to. */
export const Route = createFileRoute("/_app/day/$date/new")({
  beforeLoad: ({ params }) => {
    if (!isLocalDate(params.date)) throw notFound();
  },
  component: function ScheduleFormRoute() {
    const { date } = Route.useParams();
    return <ScheduleFormPage date={date} />;
  },
});
