/**
 * The tiles of the small month a day is chosen from (72px high: `날짜에 놓기` beside the 할 일 list and on a screen of its
 * own, the `날짜` window of a plan), in a real Chrome over the mock server (`support/day-lab.ts`): each draws what its
 * height holds and leaves the rest to its name, so no mark runs past the foot of the tile and none lies over another
 * (critic 2026.12.02-3 C-1: the photo's mark over the routine dots, the `→ 21` of a postponed plan cut at the foot). The
 * weeks before today's are scrolled into the window, where the seed has the days with a photo, an emotion, routine dots
 * and a plan postponed. jsdom has no layout: the boxes are asked here.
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

/** The calendar's scroll that is seen. */
const SCROLLER = `[...document.querySelectorAll("[class*='touch-pan-y'][class*='overflow-y-auto']")].find((each) => each.clientHeight > 0)`;

const SMALL_TILES = `(() => {
  const scroller = ${SCROLLER};
  const seen = scroller.getBoundingClientRect();
  const cells = [...scroller.querySelectorAll("[data-date]")].filter((cell) => {
    const box = cell.getBoundingClientRect();
    return box.top >= seen.top && box.bottom <= seen.bottom;
  });
  const meets = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
  const wrong = cells.flatMap((cell) => {
    const box = cell.getBoundingClientRect();
    const marks = [...cell.children].filter((part) => part.dataset.slot !== "cell-weather").map((part) => part.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0);
    const deep = [...cell.querySelectorAll("span[aria-hidden], svg")].map((part) => part.getBoundingClientRect()).filter((r) => r.height > 0);
    const cut = cell.scrollHeight > cell.clientHeight + 1 || deep.some((r) => r.bottom > box.bottom + 1);
    const over = marks.some((a, i) => marks.some((b, j) => j > i && meets(a, b)));
    return cut || over ? [(cut ? "cut: " : "over: ") + cell.getAttribute("aria-label")] : [];
  });
  return { cells: cells.length, tile: cells[0]?.getBoundingClientRect().height ?? 0, wrong };
})()`;

describe("app.calendar.35: a tile of the small month draws only what fits in it", () => {
  const check = async (tab: Tab): Promise<void> => {
    /* the weeks before today's, where the seed's photos, emotions and postponed plan are */
    await tab.evaluate(`${SCROLLER}.scrollTop -= 160`);
    await tab.evaluate(
      `new Promise((done) => { const scroller = ${SCROLLER}; let last = -1; let still = 0; const look = () => { still = scroller.scrollTop === last ? still + 1 : 0; last = scroller.scrollTop; if (still >= 20) done(true); else requestAnimationFrame(look); }; look(); })`,
    );
    await untilTrue(
      tab,
      `[...document.querySelectorAll("[role=group][aria-label$='캘린더']")].every((group) => group.getAttribute('aria-busy') === 'false')`,
    );
    const seen = await tab.evaluate<{ cells: number; tile: number; wrong: ReadonlyArray<string> }>(
      SMALL_TILES,
    );
    expect(seen.cells).toBeGreaterThanOrEqual(14);
    expect(Math.round(seen.tile)).toBe(72);
    expect(seen.wrong).toEqual([]);
  };

  test("app.calendar.35: beside the 할 일 list at 1280×800 no tile of the small month runs past its foot or has one mark over another", async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    const tab = await lab.openSomeday(1280, 800);
    await check(tab);
  }, 120_000);

  test("app.calendar.35: on the screen of its own at 390×844, where a tile is narrow and the face stands under the number, no tile runs past its foot or has one mark over another", async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    const tab = await lab.openWhen(
      "/someday",
      390,
      844,
      `document.querySelector("[aria-label$=', 날짜에 놓기']") !== null`,
    );
    await tab.evaluate(`document.querySelector("[aria-label$=', 날짜에 놓기']").click()`);
    await untilTrue(
      tab,
      `location.pathname === "/someday/place" && [...document.querySelectorAll("[role=group][aria-label$='캘린더'] [data-date]")].length >= 28`,
    );
    await check(tab);
  }, 120_000);
});
