import { createRouter, type ParsedLocation } from "@tanstack/react-router";
import { telemetry } from "~/shared/telemetry/index.ts";
import { queryClient } from "./query-client.ts";
import { RouteError } from "./route-error.tsx";
import { restoresScroll } from "./scroll-restoration.ts";
import { scrollKeyOf } from "~/shared/lib/history/index.ts";
import { routeTree } from "../routeTree.gen.ts";

/**
 * The address of the screen that is drawn. It is not the router's `resolvedLocation`, which is the last move that ran to
 * its end: the look back adds its steps' entries as it is first drawn, so the move that drew it is overtaken before its
 * end and `resolvedLocation` still says the day for a while. Asked by that one, opening it started a second page
 * transition over the first, and closing it in that while was a move from the day to the day, with no transition.
 */
let drawn: ParsedLocation | undefined;

/** The next frame the fades wait for (`holdFades`). */
let holding = 0;

/**
 * Where the head of an entered screen stands in the window: the corner of its bar, and in it that of the arrow of its way
 * back. The arrow's is where it is laid out, not where it is seen: an arrow that is pressed is sunk (`active:scale`) while
 * the screen it leaves is asked, and it stands where it stood. None: the screen drawn has no such head (a tab's first
 * screen, a page beside another). The last one is the one seen: a page over a screen comes after it.
 */
const headPlace = (): string | undefined => {
  const arrow = [
    ...document.querySelectorAll<HTMLElement>("#root [data-slot=app-bar] [data-way-back]"),
  ].at(-1);
  const bar = arrow?.closest("[data-slot=app-bar]");
  if (arrow === undefined || bar === null || bar === undefined) return undefined;
  const { x, y } = bar.getBoundingClientRect();
  return `${x},${y} ${arrow.offsetLeft},${arrow.offsetTop}`;
};

/** `headPlace` of the screen that is left, as its picture is taken, until the screen entered is drawn. */
let leftHead: string | undefined;

/**
 * Holds both fades of a page transition at their first moment, the screen before still whole, until the new screen's first
 * picture is on the display. The clock of an animation goes from the frame that starts it, and that frame is the one that
 * lays out and draws the whole new screen: on a phone it was shown up to 100ms later, with most of the fade gone by.
 *
 * It ends at the third frame. The browser takes up the second while the first is still being drawn, and the third only
 * once that one has been handed on (on the Android emulator the second came before the first picture in 6 closes of 10,
 * the third in none). The frames are the ones the transition itself goes on by: when none come (a hidden page) the browser
 * skips the transition, and with no transition there is nothing the hold is on (`index.css`).
 */
const holdFades = (): void => {
  const page = document.documentElement;
  cancelAnimationFrame(holding);
  page.setAttribute("data-page-held", "");
  holding = requestAnimationFrame(() => {
    holding = requestAnimationFrame(() => {
      holding = requestAnimationFrame(() => page.removeAttribute("data-page-held"));
    });
  });
};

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
      leftHead = headPlace();
      document.documentElement.removeAttribute("data-page-head");
      document.documentElement.setAttribute("data-page-capture", "");
      return ["page"];
    },
  },
  // the router puts a scroll back at every navigation but on the calendar tab, which stands on the month of its address (`restoresScroll`)
  scrollRestoration: restoresScroll,
  // one key for a screen's entry and the entries of the layers over it: what was scrolled under a layer is the screen's
  getScrollRestorationKey: scrollKeyOf,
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
  // set only where a page transition was asked for (`types`)
  if (!document.documentElement.hasAttribute("data-page-capture")) return;
  document.documentElement.removeAttribute("data-page-capture");
  holdFades();
});

// The new screen is in the document with its scroll put back, still inside the transition's update: nothing of it has been
// shown. Its head stands (`data-page-head`, `index.css`) when it is where the head of the screen before was. A move that
// another has overtaken does not come here, so it says nothing of the one that goes on.
router.subscribe("onRendered", () => {
  if (leftHead === undefined) return;
  document.documentElement.toggleAttribute("data-page-head", leftHead === headPlace());
  leftHead = undefined;
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
