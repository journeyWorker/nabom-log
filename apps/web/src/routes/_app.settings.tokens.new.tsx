import { createFileRoute } from "@tanstack/react-router";
import { TokenNewPage } from "~/pages/tokens/index.ts";

/** An access token to make: the page of 접근 키 만들기, from the list of 접근 키. `name` is one typed on the list's last line: the page opens with it. */
export const Route = createFileRoute("/_app/settings/tokens/new")({
  validateSearch: (search: Record<string, unknown>): { name?: string } =>
    typeof search["name"] === "string" && search["name"] !== "" ? { name: search["name"] } : {},
  component: TokenNewPage,
});
