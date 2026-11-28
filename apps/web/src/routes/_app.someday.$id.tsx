import { createFileRoute } from "@tanstack/react-router";

/** One to-do with no day, at the address of its id, so it opens again from a reload and from a link. Its page is drawn by the tab (`/someday`). */
export const Route = createFileRoute("/_app/someday/$id")({});
