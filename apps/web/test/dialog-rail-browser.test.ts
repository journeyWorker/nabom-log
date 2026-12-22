/**
 * The side navigation beside a dialog, in a real Chrome over the mock server (`support/day-lab.ts`): from 840px the screens
 * entered from a tab (감정 관리) stand in the middle of the window over the scrim, and the scrim starts at the edge of the
 * side navigation, as a form's does (`PageShell`), so the tabs beside are pressed whatever is open (design review of
 * 2026.12.02-7 J-3). Under 840px the tabs are the bar under the screen, and the scrim is over it. jsdom has no layout:
 * what is under a point is asked here. The screens of the dialog share one scroller, so where a screen opened from
 * another stands is asked here too.
 */
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import type { Tab } from "./support/browser.ts";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";

let lab: DayLab | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterAll(async () => {
  await lab?.quit();
});

/** What is under the middle of the growth tab's link, and whether a reader and Tab can reach it. */
const UNDER_THE_TAB = `(() => {
  const link = [...document.querySelectorAll("nav a")].find((each) => each.getAttribute("href") === "/growth");
  const box = link.getBoundingClientRect();
  const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
  return { x: box.left + box.width / 2, y: box.top + box.height / 2, tab: hit !== null && link.contains(hit), inert: link.closest("[inert]") !== null };
})()`;

interface Under {
  readonly x: number;
  readonly y: number;
  readonly tab: boolean;
  readonly inert: boolean;
}

const openMoods = async (width: number, height: number): Promise<Tab> => {
  if (lab === undefined) throw new Error("the lab did not start");
  return lab.openWhen(
    "/moods",
    width,
    height,
    "document.querySelectorAll('[data-slot=reorder-row]').length >= 8",
  );
};

describe("app.layout.19: from 840px the side navigation beside a dialog is pressed", () => {
  test("app.layout.19: at 1440×900 the growth tab beside 감정 관리, and beside the form of one emotion over it, is what a press lands on, and it goes to the growth tab", async () => {
    const tab = await openMoods(1440, 900);
    expect(await tab.evaluate<Under>(UNDER_THE_TAB)).toMatchObject({ tab: true, inert: false });
    // the form of one emotion over the list: a form, whose side navigation is pressed (app.tabs.31)
    await tab.evaluate(
      `document.querySelector("[data-slot=reorder-row] button:not([data-move])").click()`,
    );
    await untilTrue(tab, "document.querySelector('[data-scroll-restoration-id=page]') !== null");
    const beside = await tab.evaluate<Under>(UNDER_THE_TAB);
    expect(beside).toMatchObject({ tab: true, inert: false });
    // nothing was changed in the form: one press goes to the growth tab, as beside any form (record.emotions.17)
    await tab.click(beside.x, beside.y);
    await untilTrue(tab, "location.pathname === '/growth'");
  }, 120_000);

  test("app.layout.19: at 700×900 the tabs are the bar under the dialog, and the scrim is over them", async () => {
    const tab = await openMoods(700, 900);
    expect(await tab.evaluate<Under>(UNDER_THE_TAB)).toMatchObject({ tab: false, inert: true });
  }, 120_000);
});

/** The dialog of the shell, which scrolls from 600px. */
const PANEL = "document.querySelector('main').parentElement";

describe("app.layout.11: from 600px the settings and what is opened from them are one dialog", () => {
  test("app.layout.11: at 617×600 a screen opened from the settings scrolled down starts at its top, and the settings are where they were left on the way back", async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    const moods = "document.querySelector('main a[href=\"/moods\"]')";
    const listed =
      "location.pathname === '/moods' && document.querySelectorAll('[data-slot=reorder-row]').length >= 8";
    const tab = await lab.openWhen("/settings", 617, 600, `${moods} !== null`);
    // the emotions are read once: the next time the list is drawn whole at once, with room for a scroll that came along (a list still being read is short, and cuts it to 0)
    await tab.evaluate(`${moods}.click()`);
    await untilTrue(tab, listed);
    await tab.evaluate("history.back()");
    await untilTrue(tab, `location.pathname === "/settings" && ${moods} !== null`);
    // far enough that the row is still in sight
    await tab.evaluate(`void (${PANEL}.scrollTop = 120)`);
    await untilTrue(tab, `${PANEL}.scrollTop === 120`, 2_000);
    // the router keeps a scroll when it hears of it
    await tab.evaluate(
      "new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true))))",
    );
    await tab.evaluate(`${moods}.click()`);
    await untilTrue(tab, listed);
    // the list is taller than the dialog, so a scroll that came along would show
    await untilTrue(tab, `${PANEL}.scrollHeight - ${PANEL}.clientHeight >= 120`);
    await untilTrue(tab, `${PANEL}.scrollTop === 0`, 2_000);
    await tab.evaluate("history.back()");
    await untilTrue(tab, `location.pathname === "/settings" && ${moods} !== null`);
    await untilTrue(tab, `${PANEL}.scrollTop === 120`, 2_000);
  }, 120_000);
});
