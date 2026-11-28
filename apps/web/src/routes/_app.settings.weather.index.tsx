import { createFileRoute } from "@tanstack/react-router";
import { WeatherPage } from "~/pages/settings/index.ts";

export const Route = createFileRoute("/_app/settings/weather/")({ component: WeatherPage });
