import type { Say } from "~/shared/i18n/index.ts";
import { m } from "~/shared/i18n/index.ts";

/** The five places of the app, in the order the tabs stand (docs/design/service-v3/01-structure.md 1). */
export type TabId = "calendar" | "day" | "todo" | "growth" | "album";

export interface Tab {
  readonly id: TabId;
  /** The first screen of the tab: where the tab goes when it is pressed while it is the one that stands. */
  readonly root: "/calendar" | "/day" | "/someday" | "/growth" | "/album";
  readonly name: Say;
}

export const TABS: ReadonlyArray<Tab> = [
  { id: "calendar", root: "/calendar", name: m.common_tab_calendar },
  { id: "day", root: "/day", name: m.common_tab_day },
  { id: "todo", root: "/someday", name: m.common_tab_todo },
  { id: "growth", root: "/growth", name: m.common_tab_growth },
  { id: "album", root: "/album", name: m.common_tab_album },
];

/** The addresses under a tab's first screen that belong to it: a tab is lit by the path alone, never by its search. */
const PREFIXES: ReadonlyArray<readonly [TabId, ReadonlyArray<string>]> = [
  ["calendar", ["/calendar"]],
  ["day", ["/day"]],
  ["todo", ["/someday"]],
  // the screens a person enters from the growth tab's gear are the growth tab's
  ["growth", ["/growth", "/settings", "/feedback", "/feedback-sent", "/rejected", "/invites"]],
  ["album", ["/album"]],
];

const under = (pathname: string, prefix: string): boolean =>
  pathname === prefix || pathname.startsWith(`${prefix}/`);

/** The screens of the settings' gear: the growth tab's where the gear is in its head, and no tab's where the gear stands in the side navigation. */
const GEAR: ReadonlyArray<string> = [
  "/settings",
  "/feedback",
  "/feedback-sent",
  "/rejected",
  "/invites",
];

export const isGearPath = (pathname: string): boolean =>
  GEAR.some((prefix) => under(pathname, prefix));

/**
 * The tab an address belongs to, if it belongs to one (the routines and the emotions belong to the tab they were entered
 * from: none here). `beside` is whether the tabs stand beside the screen: the gear is theirs too and opens the settings
 * from any tab, so the settings are no tab's own there (the gear is lit, and the tab the person came from is kept).
 */
export const tabOf = (pathname: string, beside = false): TabId | undefined =>
  beside && isGearPath(pathname)
    ? undefined
    : PREFIXES.find(([, prefixes]) => prefixes.some((prefix) => under(pathname, prefix)))?.[0];

/**
 * A screen the way back from which is the tab's first screen, not the tab that was pressed to get here: the ones that
 * hold no tab of their own, the settings, and the forms. A tab is restored to one of them by its first screen and then it,
 * so the browser's back (and the head's) goes to the first screen of the tab and not to the tab visited between.
 */
export const isLeaf = (pathname: string): boolean =>
  hidesBar(pathname) || isGearPath(pathname) || tabOf(pathname) === undefined;

/**
 * Screens where a person writes or holds to one thing show no tabs (the plan's screen, the form of a to-do, a routine's
 * form, the feedback form, a new token): a bar there would be one more thing to press while a draft is open.
 */
const WITHOUT_BAR: ReadonlyArray<RegExp> = [
  /^\/day\/[^/]+\/(new|items\/[^/]+)$/,
  /^\/someday\/[^/]+$/,
  /^\/someday\/(write\/(schedule|event)|routines\/(new|[^/]+))$/,
  /^\/routines\/(new|rest|[^/]+)$/,
  /^\/feedback$/,
  /^\/settings\/(tokens\/new|export|import)$/,
];

/** A row of a day (`/day/$date/items/$id`): its page is beside the day from 600px and over it under that. */
export const isDayRow = (pathname: string): boolean =>
  /^\/day\/[^/]+\/items\/[^/]+\/?$/.test(pathname);

/** A page of the 할 일 tab (`/someday/$id`, a routine's settings or the form that adds one): its page is beside the list from 600px and over it under that. */
export const isTodoPane = (pathname: string): boolean =>
  /^\/someday\/(routines\/(new|[^/]+)|[^/]+)\/?$/.test(pathname);

export const hidesBar = (pathname: string): boolean => {
  const path = pathname.length > 1 ? pathname.replace(/\/$/, "") : pathname;
  return WITHOUT_BAR.some((pattern) => pattern.test(path));
};

/**
 * The screens a person enters from a tab and that are not that tab's own (the menu, the settings, the routines, the
 * emotions, the reports): from 600px they open as a dialog in the middle of the window, 560px at most and 80% of its
 * height, with what is behind them dimmed (docs/design/service-v3/07-responsive.md 2.3). Under 600px they are the screen.
 */
const AS_DIALOG: ReadonlyArray<RegExp> = [
  /^\/(moods|feedback-sent|rejected|invites|routines)$/,
  /^\/settings(\/(tokens|logins|export|import|licenses))?$/,
];

/** The screens that lay out their own columns across the whole window (the day: its side column is the place of what is put on it next, or the plan of a block; the 할 일 tab: its side column is the page of what was pressed in the list): the shell does not cap their width. */
export const fillsWindow = (pathname: string): boolean =>
  /^\/(calendar|day(\/\d{4}-\d{2}-\d{2}(\/items\/[^/]+)?)?)\/?$/.test(pathname) ||
  /^\/someday(\/.*)?$/.test(pathname);

export const opensAsDialog = (pathname: string): boolean => {
  const path = pathname.length > 1 ? pathname.replace(/\/$/, "") : pathname;
  return AS_DIALOG.some((pattern) => pattern.test(path));
};
