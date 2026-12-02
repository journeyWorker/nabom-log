/**
 * The tab bar and a window made lower while a field has the focus, in a real Chrome over the mock server (또뚱이,
 * 2026-12-03: on a call, the calendar had no tab bar and no way to another tab). On a phone a field can keep the focus
 * with no keyboard up (the keyboard put away with the phone's back), and the window can get lower at the same width for
 * something else than the keyboard (a call's pop-up, a split screen): the app cannot tell that from the keyboard while
 * the field has the focus, and the bar steps aside. Once the field lets go of the focus nothing is typed in, and the bar
 * is back whatever the window does next; the window as it stands then is the window's own, so the keyboard of the next
 * field is told from it.
 */
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";
import { centre, keep, LIST_READY, rest, wait } from "./support/list-order.ts";
import type { Tab } from "./support/browser.ts";

let lab: DayLab | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterAll(async () => {
  await lab?.quit();
});

const WRITE = `document.querySelector("[data-slot=day-list] input")`;
const BAR = `document.querySelector("nav[aria-label]:not([data-side-nav])")`;
/** The line under the day's name that says what was planned: nothing there takes the focus. */
const SUMMARY = `[...document.querySelectorAll("p, span, div")].find((each) => each.children.length === 0 && /^계획한 일/.test(each.textContent))`;
/** The day as its list, whatever an earlier tab of this browser chose (the choice is the device's). */
const AS_LIST = `localStorage.setItem("nabom.prefs.v1", JSON.stringify({ state: { dayView: "list" }, version: 1 }));`;
/** What the soft keyboard of the QA phones takes of the window. */
const KEYBOARD = 343;

const barShown = (tab: Tab): Promise<boolean> =>
  tab.evaluate<boolean>(`!${BAR}.hasAttribute("data-hidden") && !${BAR}.inert`);

/**
 * The day at 411x659 with its writing line pressed, the window then 30px lower at the same width with no keyboard (a
 * call's pop-up), and a press where nothing takes the focus: the writing line lets go of it and nothing else has it.
 */
const letGoOnACall = async (): Promise<Tab> => {
  const tab = await lab!.openWhen("/day", 411, 659, LIST_READY, AS_LIST);
  await tab.evaluate(`document.querySelector("[data-slot=day-scroll]").scrollTop = 100000`);
  await rest(tab);
  const write = await centre(tab, WRITE, false);
  await tab.click(write.x, write.y);
  await untilTrue(tab, `document.activeElement === ${WRITE}`);
  await tab.viewport(411, 629);
  await wait(400);
  const summary = await centre(tab, SUMMARY);
  await tab.click(summary.x, summary.y);
  await untilTrue(tab, `document.activeElement === document.body`);
  await wait(1000);
  return tab;
};

describe("the tab bar after a field lets go of the focus", () => {
  test("app.tabs.34: at 411x659 the writing line pressed, the window 30px lower at the same width with no keyboard, a press where nothing takes the focus: the tab bar is back and pressed, and 캘린더 opens the calendar over the bar", async () => {
    const tab = await letGoOnACall();
    await keep(tab, "tabbar-keyboard-let-go");
    expect(await barShown(tab)).toBe(true);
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

  test("app.tabs.34: on the same call the writing line pressed again, its keyboard up and then put away with back (the line keeps the focus): the tab bar is back", async () => {
    const tab = await letGoOnACall();
    const write = await centre(tab, WRITE);
    await tab.click(write.x, write.y);
    await untilTrue(tab, `document.activeElement === ${WRITE}`);
    await tab.viewport(411, 629 - KEYBOARD);
    await wait(600);
    expect(await barShown(tab)).toBe(false);
    await tab.viewport(411, 629);
    await wait(600);
    await keep(tab, "tabbar-keyboard-again-put-away");
    expect(await tab.evaluate<boolean>(`document.activeElement === ${WRITE}`)).toBe(true);
    expect(await barShown(tab)).toBe(true);
    await tab.close();
  }, 120_000);
});
