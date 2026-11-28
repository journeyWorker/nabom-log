import { createFileRoute } from "@tanstack/react-router";
import { ImportPage } from "~/pages/backup/index.ts";

export const Route = createFileRoute("/_app/settings/import")({ component: ImportPage });
