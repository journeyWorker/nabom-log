import { useRouter, useRouterState } from "@tanstack/react-router";
import { Effect } from "effect";
import { useEffect } from "react";
import { todayOf } from "~/shared/lib/dates.ts";
import { dayToTop, openDayAnew } from "~/shared/lib/day-place.ts";
import { useWindowClass } from "~/shared/lib/window/index.ts";
import { runBrowser, tryPromise } from "~/shared/runtime/index.ts";
import {
  hidesBar,
  isDayRow,
  isTodoPane,
  isGearPath,
  isLeaf,
  fillsWindow,
  opensAsDialog,
  tabOf,
  TABS,
  type Tab,
  type TabId,
} from "./tabs.ts";

/**
 * What each tab was last showing: its address (the month, the day, the open sheet's page) and how far it was scrolled.
 * It lives for as long as the app is open (a new launch opens the day tab at today), and in memory only: it is what
 * the person left, not a setting.
 */
const memory = new Map<TabId, { href: string; scrollY: number }>();

/**
 * The tab that stood last, for the screens that belong to no tab of their own (the routines, the emotions): they are
 * entered from a tab, and that tab stays lit while they are open and keeps them as what it last showed. The first is the day.
 */
let enteredFrom: TabId = "day";

/** How many frames a page that is still being read is given to grow tall enough to scroll to where it was left. */
const FRAMES = 40;

/** Scrolls to `top` once the page is tall enough for it; a page that is still being drawn is waited for, a little. */
const scrollBack = (top: number): void => {
  let frame = 0;
  const step = (): void => {
    const room = document.documentElement.scrollHeight - window.innerHeight;
    if (room >= top || (frame += 1) >= FRAMES)
      window.scrollTo({ top: Math.min(top, Math.max(room, 0)) });
    else requestAnimationFrame(step);
  };
  step();
};

export interface TabState {
  /** The lit tab: the one the address belongs to, or for a screen that is no tab's own the tab it was entered from. */
  readonly lit: TabId;
  /** The gear stands lit (the settings were opened from the side navigation's gear): it is lit and no tab is, though `lit` is the tab the person came from. */
  readonly gear: boolean;
  /** Whether this address shows the tabs (the screens of a form do not). */
  readonly shown: boolean;
  /** This screen lays out its own columns across the window: the shell does not cap its width. */
  readonly fills: boolean;
  /** This screen opens as a dialog in a window of 600px and more. */
  readonly dialog: boolean;
  /** What pressing the tab does: go to what it last showed, or, when it is the one that stands, back to its first screen. */
  readonly press: (tab: Tab) => void;
}

/**
 * The first screen of the tab that stands: where the way back of a screen goes when the address was opened directly and
 * nothing is behind it (the day's today for a screen entered from the day, the growth for the settings under the growth tab).
 */
export function useLitRoot(): Tab["root"] {
  const beside = useWindowClass().nav === "rail";
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const lit = tabOf(pathname, beside) ?? enteredFrom;
  return TABS.find((tab) => tab.id === lit)?.root ?? "/day";
}

/**
 * The tabs' behaviour: a tab remembers what it last showed and the scroll it was left at; pressing the tab that
 * stands goes back to its first screen (the calendar's this month, the day's today, the others' top), and does
 * nothing when it is there already. The day scrolls in a box of its own, so it is told: today that is shown goes back to its
 * top, and from any other day today is opened anew.
 */
export function useTabs(): TabState {
  const router = useRouter();
  const { pathname, href } = useRouterState({
    select: (state) => ({ pathname: state.location.pathname, href: state.location.href }),
  });
  const beside = useWindowClass().nav === "rail";
  const own = tabOf(pathname, beside);
  const lit = own ?? enteredFrom;
  /* a row of the day opens in the column beside the day from 600px, a to-do or a routine beside its list from 840px: the list stays, and so does its bar */
  const sizes = useWindowClass();
  const beside600 =
    (sizes.columns >= 2 && isDayRow(pathname)) ||
    (sizes.size === "expanded" && isTodoPane(pathname));
  const shown = !hidesBar(pathname) || beside600;
  const gear = beside && isGearPath(pathname);
  useEffect(() => {
    if (own !== undefined) enteredFrom = own;
    if (shown) memory.set(lit, { href, scrollY: window.scrollY });
  }, [own, lit, shown, href]);
  const press = (tab: Tab): void => {
    if (lit === tab.id) {
      const today = todayOf();
      /* today that is shown, at the address of its date too, goes to its top on the same page: what is kept of where it stands is its scroll's to change, and neither the router's own scroll nor a page's fade may stop it. Any other day gives way to today opened anew */
      const same =
        tab.id === "day" && (pathname === tab.root || pathname.startsWith(`/day/${today}`));
      if (same) dayToTop(today);
      else if (tab.id === "day") openDayAnew(today);
      if (href !== tab.root)
        void router.navigate({
          to: tab.root,
          replace: true,
          ...(same && { resetScroll: false, viewTransition: false }),
        });
      else if (window.scrollY > 0) window.scrollTo({ top: 0, behavior: "smooth" });
      memory.delete(tab.id);
      return;
    }
    if (shown) memory.set(lit, { href, scrollY: window.scrollY });
    const left = memory.get(tab.id);
    if (left === undefined) {
      void router.navigate({ to: tab.root });
      return;
    }
    /* a screen that has no tab of its own is put over the tab's first screen (one entry of the history after the other), so its way back is that and not the tab that was visited between */
    void runBrowser(
      Effect.gen(function* () {
        if (isLeaf(left.href.split(/[?#]/)[0] ?? left.href))
          yield* tryPromise(() => router.navigate({ to: tab.root })).pipe(
            Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause)),
          );
        /* the router puts a page it opens at its top when it has drawn it: the scroll the tab had is put back after that, not before it */
        if (left.scrollY > 0) {
          const off = router.subscribe("onRendered", () => {
            off();
            scrollBack(left.scrollY);
          });
        }
        router.history.push(left.href);
      }),
    );
  };
  return { lit, shown, gear, dialog: opensAsDialog(pathname), fills: fillsWindow(pathname), press };
}

/** The tabs in their order, for the bar and for the side navigation. */
export { TABS };
