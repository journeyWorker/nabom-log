import { createFileRoute } from "@tanstack/react-router";
import { RoutinesPage } from "~/pages/routines/index.ts";

export const Route = createFileRoute("/_app/routines/")({ component: RoutinesPage });
