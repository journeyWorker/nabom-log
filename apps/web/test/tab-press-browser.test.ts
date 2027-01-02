/**
 * A press on a tab is seen at once (#223), in a real Chrome over the mock server (`support/day-lab.ts`): the tab sinks
 * before the screen it opens is drawn. jsdom has no layout and no press.
 */
import { afterAll, afterEach, beforeAll, describe, expect, test } from "vite-plus/test";
import type { Tab } from "./support/browser.ts";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";

let lab: DayLab | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterEach(async () => {
  await lab?.closeTabs();
});
afterAll(async () => {
  await lab?.quit();
});

const link = (path: string): string => `document.querySelector('nav a[href="${path}"]')`;

const openDay = async (): Promise<Tab> => {
  if (lab === undefined) throw new Error("the lab did not start");
  return lab.openWhen(
    "/day",
    390,
    844,
    `document.querySelector('[data-slot=day-scroll]') !== null && ${link("/calendar")} !== null && !document.documentElement.matches(":active-view-transition")`,
  );
};

const NEXT_FRAME = "new Promise((done) => requestAnimationFrame(() => done(true)))";

interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
}

/** Where a tab is seen: its middle and how wide it is drawn. */
const boxOf = (tab: Tab, path: string): Promise<Box> =>
  tab.evaluate<Box>(
    `(() => { const box = ${link(path)}.getBoundingClientRect(); return { x: box.x + box.width / 2, y: box.y + box.height / 2, width: box.width }; })()`,
  );

describe("app.tabs: a press on a tab is seen at once", () => {
  test("every tab, the lit one too, is drawn sunk in the frame after it is pressed", async () => {
    const tab = await openDay();
    for (const path of ["/calendar", "/day", "/someday", "/growth", "/album"]) {
      const rest = await boxOf(tab, path);
      await tab.mouse("mousePressed", rest.x, rest.y);
      await tab.evaluate(NEXT_FRAME);
      const pressed = await boxOf(tab, path);
      // let go away from the tab: nothing is opened
      await tab.mouse("mouseReleased", rest.x, 100);
      expect(rest.width - pressed.width, path).toBeGreaterThan(1);
    }
  }, 120_000);

  /* the browser lets go of a tap's press a moment after it, whatever the screen it opens still waits for: what is asked
     is that a frame with the tab sunk is drawn before that screen is */
  test("a finger's tap: the tab is drawn sunk in a frame before the screen it opens is drawn", async () => {
    const tab = await openDay();
    const rest = await boxOf(tab, "/calendar");
    await tab.evaluate(
      `(() => {
        window.__sunk = 0;
        window.__opened = false;
        const look = () => {
          if (window.__opened) return;
          if (${rest.width} - ${link("/calendar")}.getBoundingClientRect().width > 1) window.__sunk += 1;
          requestAnimationFrame(look);
        };
        requestAnimationFrame(look);
        const start = document.startViewTransition.bind(document);
        document.startViewTransition = (asked) =>
          start({ ...asked, update: () => { window.__opened = true; return asked.update(); } });
      })()`,
    );
    await tab.touch("touchStart", rest.x, rest.y);
    await tab.touch("touchEnd", rest.x, rest.y);
    await untilTrue(tab, "window.__opened");
    expect(await tab.evaluate<number>("window.__sunk")).toBeGreaterThan(0);
  }, 120_000);
});
