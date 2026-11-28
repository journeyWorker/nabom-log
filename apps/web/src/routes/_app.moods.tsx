import { createFileRoute } from "@tanstack/react-router";
import { MoodsPage } from "~/pages/moods/index.ts";

/** The person's emotions to manage (add, rename, hide, move), from the 감정 section of a day. */
export const Route = createFileRoute("/_app/moods")({ component: MoodsPage });
