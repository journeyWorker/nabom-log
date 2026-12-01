import { createRouter } from "@tanstack/react-router";
import { installLayerHistory } from "~/shared/lib/history/index.ts";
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

// a sheet, a question or a layer over a screen has an entry of its own: the browser's and the phone's back close it first
installLayerHistory(router);

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
