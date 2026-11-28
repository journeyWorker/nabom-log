import { createFileRoute } from "@tanstack/react-router";
import { RoutineAddPage } from "~/pages/routines/index.ts";

/** A routine to add: the page of 루틴 추가, from a day's page or from 루틴 관리. */
export const Route = createFileRoute("/_app/routines/new")({ component: RoutineAddPage });
