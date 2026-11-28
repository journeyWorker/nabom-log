import { createFileRoute } from "@tanstack/react-router";
import { InvitesPage } from "~/pages/invites/index.ts";

export const Route = createFileRoute("/_app/invites")({ component: InvitesPage });
