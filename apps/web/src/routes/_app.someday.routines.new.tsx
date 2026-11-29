import { createFileRoute } from "@tanstack/react-router";

/**
 * The form that adds a routine, opened from the 루틴 group of the 할 일 tab. Drawn by the tab (`/someday`). `name` is a
 * name typed on the group's last line: the form opens with it.
 */
export const Route = createFileRoute("/_app/someday/routines/new")({
  validateSearch: (search: Record<string, unknown>): { name?: string } =>
    typeof search["name"] === "string" && search["name"] !== "" ? { name: search["name"] } : {},
});
