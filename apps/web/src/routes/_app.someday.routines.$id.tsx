import { createFileRoute } from "@tanstack/react-router";

/** One routine's settings, opened from the 루틴 group of the 할 일 tab, at the address of its id. Drawn by the tab (`/someday`). */
export const Route = createFileRoute("/_app/someday/routines/$id")({});
