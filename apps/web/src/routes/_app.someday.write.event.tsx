import { createFileRoute } from "@tanstack/react-router";
import { EventWritePage } from "~/pages/someday/index.ts";

/** `이벤트 적기`: a title and a day; a page over the list of the 할 일 tab. */
export const Route = createFileRoute("/_app/someday/write/event")({
  component: EventWritePage,
});
