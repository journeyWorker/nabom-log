import { createFileRoute } from "@tanstack/react-router";
import { LicensesPage } from "~/pages/settings/index.ts";

export const Route = createFileRoute("/_app/settings/licenses")({ component: LicensesPage });
