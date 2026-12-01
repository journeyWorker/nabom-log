import { createFileRoute } from "@tanstack/react-router";
import { RoutineAddPage } from "~/pages/routines/index.ts";

/**
 * A routine to add: the page of 루틴 추가, from a day's page or from the last line of 루틴 관리. `name` is a name typed on
 * that line: the form opens with it.
 */
export const Route = createFileRoute("/_app/routines/new")({
  validateSearch: (search: Record<string, unknown>): { name?: string } =>
    typeof search["name"] === "string" && search["name"] !== "" ? { name: search["name"] } : {},
  component: RoutineAddPage,
});
