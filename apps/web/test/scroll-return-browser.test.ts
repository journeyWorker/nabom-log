/**
 * The list of the 할 일 tab stands where it was scrolled to when what was opened from it is left, in a real Chrome over the mock
 * server (`support/day-lab.ts`). Under 840px what is opened is the whole screen and the list under it is not laid out: it
 * comes back as tall as it was in the first frame it is drawn in, so the scroll that is put back then is the one it had,
 * and nothing moves after it (D40).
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

/** Where the page stands in one frame: how far it is scrolled and how tall it is. */
type Stands = readonly [scrolled: number, tall: number];
const STANDS = "[window.scrollY, document.documentElement.scrollHeight]";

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

const ROWS = "[data-slot=someday-rows]";
const DOORS = {
  place: `document.querySelector("${ROWS} [data-opener^='place:']")`,
  title: `document.querySelector("${ROWS} [data-opener]:not([data-opener^='place:'])")`,
  routine: `[...document.querySelectorAll("main [data-opener]")].at(-1)`,
} as const;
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
      await tab.evaluate("window.scrollTo(0, 287)");
      await tab.evaluate(
        "new Promise((drawn) => requestAnimationFrame(() => requestAnimationFrame(drawn)))",
      );
      const left = await tab.evaluate<Stands>(STANDS);
      expect(left[0]).toBe(287);

      await tab.evaluate(`${DOORS[door]}.click()`);
      await untilTrue(
        tab,
        `location.pathname !== "/someday" && ${ARROW} !== undefined && ${STILL}`,
      );
      await untilTrue(tab, AT_REST);
      await tab.evaluate("window.__frames = undefined");
      await tab.evaluate(way === "the arrow" ? `${ARROW}.click()` : "history.back()");
      await untilTrue(
        tab,
        `location.pathname === "/someday" && window.__frames !== undefined && ${STILL}`,
      );
      await untilTrue(tab, AT_REST);

      // in the first frame of the list, and in every one after it
      const frames = await tab.evaluate<ReadonlyArray<Stands>>("window.__frames");
      expect(frames.filter((each) => String(each) !== String(left)).slice(0, 5)).toEqual([]);
      expect(await tab.evaluate(`document.querySelector("main h1").textContent`)).toBe(
        m.common_tab_todo(),
      );
    },
    120_000,
  );
});
