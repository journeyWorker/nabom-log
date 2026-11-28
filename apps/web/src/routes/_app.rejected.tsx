import { createFileRoute } from "@tanstack/react-router";
import { RejectedPage } from "~/pages/rejected/index.ts";

export const Route = createFileRoute("/_app/rejected")({ component: RejectedPage });
