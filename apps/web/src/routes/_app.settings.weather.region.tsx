import { createFileRoute } from "@tanstack/react-router";
import { RegionPage } from "~/pages/settings/index.ts";

export const Route = createFileRoute("/_app/settings/weather/region")({ component: RegionPage });
