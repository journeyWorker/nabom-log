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
  defaultViewTransition: {
    types: ({ fromLocation, toLocation, pathChanged }) => {
      if (fromLocation === undefined) return false;
      // The calendar's visible month is driven by its own scrolling surface, not route navigation.
      const changedMonth =
        (toLocation.pathname === "/album" || toLocation.pathname === "/growth") &&
        fromLocation.searchStr !== toLocation.searchStr;
      if (!pathChanged && !changedMonth) return false;
      document.documentElement.setAttribute("data-page-capture", "");
      return ["page"];
    },
  },
  // the router puts a scroll back at every navigation but on the calendar tab, which stands on the month of its address (`restoresScroll`)
  scrollRestoration: restoresScroll,
  // from 600px the shell's dialog scrolls inside a panel that stays while the screens in it change (`AppShell`): a screen newly opened there starts at its top
  scrollToTopSelectors: ['[data-scroll-restoration-id="panel"]'],
  // a screen that threw: the app says so in its own words (`RouteError`), and PostHog hears which error it was
  defaultErrorComponent: RouteError,
  defaultOnCatch: (error) => telemetry.exception(error, { failure: "render" }),
});

// This fires inside the transition update, between its old and new captures. The incoming page
// must paint and receive input as live DOM, not as a view-transition snapshot.
router.subscribe("onBeforeRouteMount", () => {
  document.documentElement.removeAttribute("data-page-capture");
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
