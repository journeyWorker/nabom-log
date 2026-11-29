import { createRouter } from "@tanstack/react-router";
import { telemetry } from "~/shared/telemetry/index.ts";
import { queryClient } from "./query-client.ts";
import { routeTree } from "../routeTree.gen.ts";

export const router = createRouter({
  routeTree,
  context: { queryClient },
  defaultPreload: "intent",
  scrollRestoration: true,
  // a screen that threw: the app shows the router's error screen, and PostHog hears which error it was
  defaultOnCatch: (error) => telemetry.exception(error, { failure: "render" }),
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
