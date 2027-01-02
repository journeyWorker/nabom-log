import { createFileRoute } from "@tanstack/react-router";
import { LoginsPage } from "~/pages/logins/index.ts";

export const Route = createFileRoute("/_app/settings/logins")({ component: LoginsPage });
