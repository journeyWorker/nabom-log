import { createFileRoute } from "@tanstack/react-router";
import { TokensPage } from "~/pages/tokens/index.ts";

export const Route = createFileRoute("/_app/settings/tokens/")({ component: TokensPage });
