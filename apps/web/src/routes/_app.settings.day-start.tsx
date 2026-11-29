import { createFileRoute } from "@tanstack/react-router";
import { DayStartPage } from "~/pages/settings/index.ts";

export const Route = createFileRoute("/_app/settings/day-start")({ component: DayStartPage });
