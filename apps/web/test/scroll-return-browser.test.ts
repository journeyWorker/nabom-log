/**
 * The list of the 할 일 tab stands where it was scrolled to when what was opened from it is left, in a real Chrome over the mock
 * server (`support/day-lab.ts`). Under 840px what is opened is the whole screen and the list under it is not laid out: it
 * comes back as tall as it was in the first frame it is drawn in, so the scroll that is put back then is the one it had,
 * and nothing moves after it (D40), nor when a to-do has left the list meanwhile.
 */
import { afterAll, afterEach, beforeAll, describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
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

const ROWS = "[data-slot=someday-rows]";
const DOORS = {
  place: `document.querySelector("${ROWS} [data-opener^='place:']")`,
  title: `document.querySelector("${ROWS} [data-opener]:not([data-opener^='place:'])")`,
  routine: `[...document.querySelectorAll("main [data-opener]")].at(-1)`,
} as const;

/** Where the page stands in one frame: how far it is scrolled, how tall it is, and where the last line of its last group (루틴) is in the window. */
type Stands = readonly [scrolled: number, tall: number, last: number];
const STANDS = `[window.scrollY, document.documentElement.scrollHeight, ${DOORS.routine}?.getBoundingClientRect().top]`;

/** From before the app's own scripts: `window.__frames` has where the page stands in each frame from the last page move's new screen on. */
const NOTES_FRAMES = `(() => {
  const start = Document.prototype.startViewTransition;
  Document.prototype.startViewTransition = function (asked) {
    return start.call(this, {
      ...asked,
      update: async () => {
        await asked.update();
        const frames = (window.__frames = [${STANDS}]);
        const frame = () => {
          if (window.__frames !== frames) return;
          frames.push(${STANDS});
          requestAnimationFrame(frame);
        };
        requestAnimationFrame(frame);
      },
    });
  };
})()`;

const STILL = `!document.documentElement.matches(":active-view-transition")`;
/** The page has stood in one place for 30 frames. */
const AT_REST = `window.__frames.length > 30 && window.__frames.slice(-30).every((each) => String(each) === String(window.__frames.at(-1)))`;

/** The way out in the head of what is open: `←`, or `×` where it stands as a page of the tab from 600px. */
const ARROW = `[...document.querySelectorAll("#root [data-slot=app-bar] button")].findLast((each) => each.getClientRects().length > 0 && ${JSON.stringify([m.common_back(), m.common_close()])}.includes(each.getAttribute("aria-label")))`;

const openList = async (width: number, height: number): Promise<Tab> => {
  if (lab === undefined) throw new Error("the lab did not start");
  const tab = await lab.openWhen(
    "/someday",
    width,
    height,
    `${DOORS.place} !== null && ${DOORS.routine}.closest("${ROWS}") === null && document.querySelector("[data-arriving]") === null && ${STILL}`,
    NOTES_FRAMES,
  );
  // what was read last has opened to its height
  await tab.evaluate(
    `new Promise((done) => { let last = 0; let still = 0; const look = () => { const now = document.documentElement.scrollHeight; still = now === last ? still + 1 : 0; last = now; if (still >= 30) done(true); else requestAnimationFrame(look); }; look(); })`,
  );
  return tab;
};

/** Scrolls the list down and says where it stands. */
const scrollDown = async (tab: Tab): Promise<Stands> => {
  await tab.evaluate("window.scrollTo(0, 287)");
  await tab.evaluate(
    "new Promise((drawn) => requestAnimationFrame(() => requestAnimationFrame(drawn)))",
  );
  const left = await tab.evaluate<Stands>(STANDS);
  expect(left[0]).toBe(287);
  return left;
};

/** Presses `door` in the list and waits until what it opens has come to rest. */
const openFrom = async (tab: Tab, door: keyof typeof DOORS): Promise<void> => {
  await tab.evaluate(`${DOORS[door]}.click()`);
  await untilTrue(tab, `location.pathname !== "/someday" && ${ARROW} !== undefined && ${STILL}`);
  await untilTrue(tab, AT_REST);
};

/** Leaves what is open and says where the list stood in its first frame and in every one after it, until it has come to rest. */
const framesBack = async (
  tab: Tab,
  way: "the arrow" | "the browser's back",
): Promise<ReadonlyArray<Stands>> => {
  await tab.evaluate("window.__frames = undefined");
  await tab.evaluate(way === "the arrow" ? `${ARROW}.click()` : "history.back()");
  await untilTrue(
    tab,
    `location.pathname === "/someday" && window.__frames !== undefined && ${STILL}`,
  );
  await untilTrue(tab, AT_REST);
  return tab.evaluate<ReadonlyArray<Stands>>("window.__frames");
};

describe("the list of the 할 일 tab stands where it was left", () => {
  test.each([
    ["날짜에 놓기", "place", "the arrow", 384, 778],
    ["날짜에 놓기", "place", "the browser's back", 384, 778],
    ["a to-do", "title", "the arrow", 384, 778],
    ["a to-do", "title", "the browser's back", 384, 778],
    ["a routine", "routine", "the arrow", 384, 778],
    ["날짜에 놓기", "place", "the arrow", 700, 778],
  ] as const)(
    "%s opened (%s) and left by %s at %i px",
    async (_, door, way, width, height) => {
      const tab = await openList(width, height);
      const left = await scrollDown(tab);
      await openFrom(tab, door);

      // in the first frame of the list, and in every one after it
      const frames = await framesBack(tab, way);
      expect(frames.filter((each) => String(each) !== String(left)).slice(0, 5)).toEqual([]);
      expect(await tab.evaluate(`document.querySelector("main h1").textContent`)).toBe(
        m.common_tab_todo(),
      );
    },
    120_000,
  );

  test("a to-do put on a day while the list was away: what is under the shorter list is in its place from the first frame", async () => {
    const tab = await openList(384, 778);
    const left = await scrollDown(tab);
    const row = await tab.evaluate<string>(`${DOORS.place}.closest("[data-key]").dataset.key`);
    await openFrom(tab, "place");
    await tab.evaluate(
      `[...document.querySelectorAll("#root button")].find((each) => each.getClientRects().length > 0 && each.textContent === ${JSON.stringify(m.plan_sheet_untimed())}).click()`,
    );
    await untilTrue(
      tab,
      `![...document.querySelectorAll("${ROWS} [data-key]")].some((each) => each.dataset.key === ${JSON.stringify(row)})`,
    );

    const frames = await framesBack(tab, "the arrow");
    const rests = frames.at(-1);
    expect(rests?.[0]).toBe(left[0]);
    expect(rests?.[1]).toBeLessThan(left[1]);
    expect(frames.filter((each) => String(each) !== String(rests)).slice(0, 5)).toEqual([]);
  }, 120_000);
});
