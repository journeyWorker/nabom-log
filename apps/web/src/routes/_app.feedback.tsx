import { createFileRoute } from "@tanstack/react-router";
import { FeedbackPage } from "~/pages/feedback/index.ts";

export const Route = createFileRoute("/_app/feedback")({ component: FeedbackPage });
