import { createFileRoute } from "@tanstack/react-router";
import { SettingsPage } from "~/pages/settings/index.ts";

export const Route = createFileRoute("/_app/settings/")({ component: SettingsPage });
