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
import { openDayLab, todayIn, untilTrue, type DayLab } from "./support/day-lab.ts";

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

/** The visible tiles of the small month, the weeks before today's scrolled in: none runs past its foot or has one mark over another. */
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

describe("app.calendar.35: a tile of the small month draws only what fits in it", () => {
  test("app.calendar.35: beside the 할 일 list at 1280×800 no tile of the small month runs past its foot or has one mark over another", async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    const tab = await lab.openSomeday(1280, 800);
    await check(tab);
  }, 120_000);

  /* 384×854 and 411×866 are the phones of the QA of 2026.12.02-7 (P3-3: at 384 a past day's emotion, its plan's circle and its routine dots ran past the foot) */
  for (const [width, height] of [
    [390, 844],
    [384, 854],
    [411, 866],
  ] as const)
    test(`app.calendar.35: on the screen of its own at ${width}×${height}, where a tile is narrow and the face may stand under the number, no tile runs past its foot or has one mark over another`, async () => {
      if (lab === undefined) throw new Error("the lab did not start");
      const tab = await lab.openWhen(
        "/someday",
        width,
        height,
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

describe("app.calendar.37: a narrow tile in a month with a band draws only what fits in it", () => {
  test("app.calendar.37: at 384×854, where the face stands under the number, a month with a two-day appointment keeps a lane in every tile and today's emotion and plans stay inside its tile", async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    await lab.fresh();
    // `?mock=default` puts the seed in the mock's memory, where a test can add to it
    const tab = await lab.openWhen(
      "/someday?mock=default",
      384,
      854,
      `localStorage.getItem("nabom.mock.db.v3") !== null`,
    );
    // a two-day appointment on the first two days of this month: every tile of the month keeps a lane for its band
    await tab.evaluate(
      `(() => { const db = JSON.parse(localStorage.getItem("nabom.mock.db.v3")); const today = ${JSON.stringify(await todayIn(tab))}; const first = today.slice(0, 8) + "01"; const second = today.slice(0, 8) + "02"; const like = db.items.find((item) => item.placement.kind === "date" && item.placement.on === today); const id = like.id.slice(0, -4) + "7001"; if (!db.items.some((item) => item.id === id)) db.items.push({ ...like, id, chainRoot: id, chainRootOn: first, title: "이틀 여행", category: "appointment", outcome: "open", doneOn: undefined, placement: { kind: "date", on: first }, when: { kind: "span", to: second } }); localStorage.setItem("nabom.mock.db.v3", JSON.stringify(db)); })()`,
    );
    // what the device kept of the month is forgotten: the month is read again, with the band
    await tab.evaluate(
      `(async () => { for (const { name } of await indexedDB.databases()) { const db = await new Promise((done, fail) => { const open = indexedDB.open(name); open.onsuccess = () => done(open.result); open.onerror = fail; }); if (db.objectStoreNames.contains("queryCache")) await new Promise((done) => { const tx = db.transaction("queryCache", "readwrite"); tx.objectStore("queryCache").clear(); tx.oncomplete = done; }); db.close(); } })()`,
    );
    await tab.goto(`${await tab.evaluate<string>("location.origin")}/someday`);
    await untilTrue(tab, `document.querySelector("[aria-label$=', 날짜에 놓기']") !== null`);
    await tab.evaluate(`document.querySelector("[aria-label$=', 날짜에 놓기']").click()`);
    await untilTrue(
      tab,
      `location.pathname === "/someday/place" && [...document.querySelectorAll("[role=group][aria-label$='캘린더'] [data-date]")].length >= 28 && document.querySelector("[data-slot=cell-bands]") !== null`,
    );
    await check(tab);
  }, 120_000);
});
