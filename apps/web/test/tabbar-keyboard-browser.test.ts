/**
 * The tab bar and a window made lower while a field has the focus, in a real Chrome over the mock server (또뚱이,
 * 2026-12-03: on a call, the calendar had no tab bar and no way to another tab). On a phone a field can keep the focus
 * with no keyboard up (the keyboard put away with the phone's back), and the window can get lower at the same width for
 * something else than the keyboard (a call's pop-up, a split screen): the app cannot tell that from the keyboard while
 * the field has the focus, and the bar steps aside. Once the field lets go of the focus nothing is typed in, and the bar
 * is back whatever the window does next.
 */
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";
import { centre, keep, LIST_READY, rest, wait } from "./support/list-order.ts";

let lab: DayLab | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterAll(async () => {
  await lab?.quit();
});

const WRITE = `document.querySelector("[data-slot=day-list] input")`;
const BAR = `document.querySelector("nav[aria-label]:not([data-side-nav])")`;
/** The day as its list, whatever an earlier tab of this browser chose (the choice is the device's). */
const AS_LIST = `localStorage.setItem("nabom.prefs.v1", JSON.stringify({ state: { dayView: "list" }, version: 1 }));`;

describe("the tab bar after a field lets go of the focus", () => {
  test("app.tabs.34: at 411x659 the writing line pressed, the window 30px lower at the same width with no keyboard, the day's name pressed: the tab bar is back and pressed, and 캘린더 opens the calendar over the bar", async () => {
    const tab = await lab!.openWhen("/day", 411, 659, LIST_READY, AS_LIST);
    await tab.evaluate(`document.querySelector("[data-slot=day-scroll]").scrollTop = 100000`);
    await rest(tab);
    const write = await centre(tab, WRITE, false);
    await tab.click(write.x, write.y);
    await untilTrue(tab, `document.activeElement === ${WRITE}`);
    /* the window is lower for something else than a keyboard: the field still has the focus */
    await tab.viewport(411, 629);
    await wait(400);
    const name = await centre(tab, `document.querySelector("h1")`);
    await tab.click(name.x, name.y);
    await untilTrue(tab, `document.activeElement !== ${WRITE}`);
    await wait(600);
    await keep(tab, "tabbar-keyboard-let-go");
    expect(
      await tab.evaluate<boolean>(`!${BAR}.hasAttribute("data-hidden") && !${BAR}.inert`),
    ).toBe(true);
    const calendar = await centre(tab, `[...${BAR}.querySelectorAll("a")][0]`, false);
    await tab.click(calendar.x, calendar.y);
    await untilTrue(
      tab,
      `location.pathname === "/calendar" && document.querySelectorAll("[role=group][aria-label$='캘린더'] button").length >= 28`,
    );
    await wait(600);
    await keep(tab, "tabbar-keyboard-calendar");
    expect(
      await tab.evaluate<{ hidden: boolean; room: string }>(
        `({ hidden: ${BAR}.hasAttribute("data-hidden"), room: getComputedStyle(document.documentElement).getPropertyValue("--bar-room") })`,
      ),
    ).toEqual({ hidden: false, room: expect.stringMatching(/^\d+px$/) });
    await tab.close();
  }, 120_000);
});
