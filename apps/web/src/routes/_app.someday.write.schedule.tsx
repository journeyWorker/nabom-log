import { createFileRoute } from "@tanstack/react-router";
import { ScheduleWritePage } from "~/pages/someday/index.ts";

/** `일정 적기`: a title, a day and an hour; a page over the list of the 할 일 tab. */
export const Route = createFileRoute("/_app/someday/write/schedule")({
  component: ScheduleWritePage,
});
