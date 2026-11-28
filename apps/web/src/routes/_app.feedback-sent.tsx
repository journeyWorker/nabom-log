import { createFileRoute } from "@tanstack/react-router";
import { SentReportsPage } from "~/pages/feedback/index.ts";

export const Route = createFileRoute("/_app/feedback-sent")({ component: SentReportsPage });
