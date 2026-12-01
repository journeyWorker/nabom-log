import { createRouter } from "@tanstack/react-router";
import { telemetry } from "~/shared/telemetry/index.ts";
import { queryClient } from "./query-client.ts";
import { RouteError } from "./route-error.tsx";
import { restoresScroll } from "./scroll-restoration.ts";
import { routeTree } from "../routeTree.gen.ts";

export const router = createRouter({
  routeTree,
  context: { queryClient },
  defaultPreload: "intent",
  // the router puts a scroll back at every navigation but on the calendar tab, which stands on the month of its address (`restoresScroll`)
  scrollRestoration: restoresScroll,
  // a screen that threw: the app says so in its own words (`RouteError`), and PostHog hears which error it was
  defaultErrorComponent: RouteError,
  defaultOnCatch: (error) => telemetry.exception(error, { failure: "render" }),
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
