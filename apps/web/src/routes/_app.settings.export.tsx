import { createFileRoute } from "@tanstack/react-router";
import { ExportPage } from "~/pages/backup/index.ts";

export const Route = createFileRoute("/_app/settings/export")({ component: ExportPage });
