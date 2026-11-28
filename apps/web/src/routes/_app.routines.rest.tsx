import { createFileRoute } from "@tanstack/react-router";
import { parseRestSearch, RestPage } from "~/pages/routines/index.ts";

export const Route = createFileRoute("/_app/routines/rest")({
  /* the routine the rest was opened from (the 쉬기 of its page), and the form's choices, kept in the address */
  validateSearch: parseRestSearch,
  component: RestPage,
});
