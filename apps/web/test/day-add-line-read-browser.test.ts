/**
 * Another day opened with its read late (QA 2026.12.02-2 P3-5): the day is drawn once its read is in, with the writing
 * line where its rows put it. Nothing the person did moves it after that: the line did not slide in from where it stood
 * with no rows (150ms, from its own layout animation), which the read, not the person, had put it to.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "vite-plus/test";
import { openDayLab, todayIn, untilTrue, type DayLab } from "./support/day-lab.ts";
import { ROWS_BOX } from "./support/day-scroll.ts";
import { centre, LIST_READY, wait } from "./support/list-order.ts";
import { holdPagesAt } from "./support/test-clock.ts";

/* the day pressed is two days on in the week strip, which shows today's week from Sunday: on a Wednesday afternoon it is
   that Friday, at every hour and on every weekday the test is run (from a Friday or a Saturday it is in the next week);
   held at each test, after the run's clock (`NABOM_TEST_NOW`) has set its own */
let release: (() => void) | undefined;
beforeEach(() => {
  release = holdPagesAt("2026-12-02T14:00:00+09:00");
});
afterEach(() => {
  release?.();
});
let lab: DayLab | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterAll(async () => {
  await lab?.quit();
});

const LIST = `localStorage.setItem("nabom.prefs.v1", JSON.stringify({ state: { dayView: "list" }, version: 1 }));`;
/** The read of the lists' orders answers 1.5s late (the read only). */
const SLOW_ORDERS = `(() => { const real = window.fetch.bind(window); window.fetch = async (input, init) => { const url = new URL(typeof input === "string" ? input : input instanceof Request ? input.url : String(input), location.href); if (url.pathname.endsWith("/v1/list-orders") && window.__slow === true) await new Promise((done) => setTimeout(done, 1500)); return real(input, init); }; })();`;
const WRITE = `document.querySelector("[data-slot=day-list] input")`;

describe("the writing line of a day opened with a late read", () => {
  test("schedule.list-order.50: (QA P3-5) from the first frame the day is seen the writing line stands where it ends up", async () => {
    const tab = await lab!.openWhen("/day", 411, 866, LIST_READY, `${LIST}${SLOW_ORDERS}`);
    await tab.evaluate(
      `document.querySelector("[data-slot=list-rows] > [data-slot=reorder-row] [data-move=down]").click()`,
    );
    await untilTrue(tab, `localStorage.getItem("nabom.mock.db.v3") !== null`);
    await wait(2500);
    const today = await todayIn(tab);
    const target = await tab.evaluate<string>(
      `(() => { const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date(Date.parse(${JSON.stringify(`${today}T12:00:00+09:00`)}) + 2 * 86400000)); const db = JSON.parse(localStorage.getItem("nabom.mock.db.v3")); const today = ${JSON.stringify(today)}; const like = db.items.find((item) => item.placement.kind === "date" && item.placement.on === today && item.outcome === "open"); for (let at = 1; at <= 3; at += 1) { const id = like.id.slice(0, -4) + String(8000 + at); if (db.items.some((item) => item.id === id)) continue; db.items.push({ ...like, id, chainRoot: id, title: "뒷날 " + at, placement: { ...like.placement, on: day } }); } localStorage.setItem("nabom.mock.db.v3", JSON.stringify(db)); return day; })()`,
    );
    await tab.evaluate(
      `(async () => { for (const { name } of await indexedDB.databases()) { const db = await new Promise((done, fail) => { const open = indexedDB.open(name); open.onsuccess = () => done(open.result); open.onerror = fail; }); if (db.objectStoreNames.contains("queryCache")) await new Promise((done) => { const tx = db.transaction("queryCache", "readwrite"); tx.objectStore("queryCache").clear(); tx.oncomplete = done; }); db.close(); } })()`,
    );
    await tab.goto(await tab.evaluate<string>("location.href"));
    await untilTrue(tab, LIST_READY, 60_000);
    await wait(500);
    await tab.evaluate(
      `(() => { window.__slow = true; window.__line = []; const tick = () => { const scroll = document.querySelector("[data-slot=day-scroll]"); const line = ${WRITE}; if (scroll !== null && line !== null && getComputedStyle(${ROWS_BOX}).visibility === "visible") window.__line.push([Math.round(performance.now()), Math.round((line.getBoundingClientRect().top - scroll.getBoundingClientRect().top + scroll.scrollTop) * 10) / 10, document.querySelectorAll("[data-slot=list-rows] > [data-slot=reorder-row]").length]); requestAnimationFrame(tick); }; requestAnimationFrame(tick); window.__since = performance.now(); })()`,
    );
    const day = await centre(tab, `document.querySelector("[data-place-day='${target}']")`);
    await tab.click(day.x, day.y);
    await untilTrue(
      tab,
      `window.__line.some(([at, top, rows]) => at > window.__since && rows >= 3)`,
      20_000,
    );
    await wait(600);
    const seen = await tab.evaluate<ReadonlyArray<readonly [number, number, number]>>(
      `window.__line.filter(([at, , rows]) => at > window.__since && rows >= 3)`,
    );
    const final = seen.at(-1)?.[1] ?? 0;
    const moved = seen.filter(([, top]) => Math.abs(top - final) > 1);
    expect(seen.length).toBeGreaterThan(3);
    expect(moved).toEqual([]);
    await tab.close();
  }, 180_000);
});
