import { createFileRoute } from "@tanstack/react-router";
import { SomedayPage } from "~/pages/someday/index.ts";

export const Route = createFileRoute("/_app/someday/")({ component: SomedayPage });
