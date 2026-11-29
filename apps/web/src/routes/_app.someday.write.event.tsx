import { createFileRoute } from "@tanstack/react-router";
import { EventWritePage } from "~/pages/someday/index.ts";

/** `이벤트 적기`: a title, days, a repeat and a time; a page over the list of the 할 일 tab. `title` is one typed on the 이벤트 group's last line: the page opens with it. */
export const Route = createFileRoute("/_app/someday/write/event")({
  validateSearch: (search: Record<string, unknown>): { title?: string } =>
    typeof search["title"] === "string" && search["title"] !== "" ? { title: search["title"] } : {},
  component: EventWritePage,
});
