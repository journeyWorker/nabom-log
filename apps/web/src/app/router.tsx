import { createRouter, type ParsedLocation } from "@tanstack/react-router";
import { telemetry } from "~/shared/telemetry/index.ts";
import { queryClient } from "./query-client.ts";
import { RouteError } from "./route-error.tsx";
import { restoresScroll } from "./scroll-restoration.ts";
import { routeTree } from "../routeTree.gen.ts";

/**
 * The address of the screen that is drawn. It is not the router's `resolvedLocation`, which is the last move that ran to
 * its end: the look back adds its steps' entries as it is first drawn, so the move that drew it is overtaken before its
 * end and `resolvedLocation` still says the day for a while. Asked by that one, opening it started a second page
 * transition over the first, and closing it in that while was a move from the day to the day, with no transition.
 */
let drawn: ParsedLocation | undefined;

export const router = createRouter({
  routeTree,
  context: { queryClient },
  defaultPreload: "intent",
  defaultViewTransition: {
    types: ({ toLocation }) => {
      if (drawn === undefined) return false;
      // The calendar's visible month is driven by its own scrolling surface, not route navigation.
      const changedMonth =
        (toLocation.pathname === "/album" || toLocation.pathname === "/growth") &&
        drawn.searchStr !== toLocation.searchStr;
      if (drawn.pathname === toLocation.pathname && !changedMonth) return false;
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
router.subscribe("onBeforeRouteMount", ({ toLocation }) => {
  drawn = toLocation;
  document.documentElement.removeAttribute("data-page-capture");
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
