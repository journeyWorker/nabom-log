import { createFileRoute } from "@tanstack/react-router";
import { TokenNewPage } from "~/pages/tokens/index.ts";

/** An access token to make: the page of 접근 키 만들기, from the list of 접근 키. */
export const Route = createFileRoute("/_app/settings/tokens/new")({ component: TokenNewPage });
