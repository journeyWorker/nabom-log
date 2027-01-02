/**
 * A day whose order comes late (a slow connection), in the app itself (`support/day-lab.ts`: the dev server with its mock
 * account, a real Chrome): the rows stand once, in the day's own order, when the day is opened, and again when another day
 * is opened in the same page by the week strip or a swipe of it. They never stand in the order they were written first and
 * then move to the order kept (D40), nor slide from the places they were laid out in to the places the order kept gives them
 * (the names of the rows in order do not tell that: the tops of the rows at each frame do), and the day before's rows do not
 * stay while the next is read. Tuesday 1 December 2026 in Seoul; the days opened here are each given two more rows and an
 * order that is not the written one.
 */
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import type { Tab } from "./support/browser.ts";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";
import { ROWS_BOX } from "./support/day-scroll.ts";
import { keep, LIST_READY, wait } from "./support/list-order.ts";
import { clockShim } from "./support/test-clock.ts";

let lab: DayLab | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterAll(async () => {
  await lab?.quit();
});

const NOW = Date.parse("2026-12-01T10:00:00+09:00");

/** The read of the lists' orders answers 1.5s late (the read only: `/v1/list-orders`, not its writes). */
const SLOW_ORDERS = `(() => { const real = window.fetch.bind(window); window.fetch = async (input, init) => { const url = new URL(typeof input === "string" ? input : input instanceof Request ? input.url : String(input), location.href); if (url.pathname.endsWith("/v1/list-orders")) await new Promise((done) => setTimeout(done, 1500)); return real(input, init); }; })();`;

/** Each change of what the day's list shows: the moment, and its rows' names in order, or `(hidden)` while it is not seen. */
const RECORDER = `(() => { window.__rows = []; const tick = () => { const scroll = document.querySelector("[data-slot=day-scroll]"); if (scroll != null) { const names = getComputedStyle(${ROWS_BOX}).visibility === "visible" ? [...document.querySelectorAll("[data-slot=list-rows] > [data-slot=reorder-row]")].map((row) => row.dataset.name).join(" | ") : "(hidden)"; if (window.__rows.at(-1)?.[1] !== names) window.__rows.push([Math.round(performance.now()), names]); } requestAnimationFrame(tick); }; requestAnimationFrame(tick); })();`;

/** Each change of where the day's rows stand: the moment, and each row's name with its top in the scroll's own pixels (a row sliding into its place is a change at every frame), or `(hidden)` while the day is not seen. */
const PLACES = `(() => { window.__places = []; const tick = () => { const scroll = document.querySelector("[data-slot=day-scroll]"); if (scroll != null) { const top = scroll.getBoundingClientRect().top - scroll.scrollTop; const seen = getComputedStyle(${ROWS_BOX}).visibility === "visible" ? [...document.querySelectorAll("[data-slot=list-rows] > [data-slot=reorder-row]")].map((row) => row.dataset.name + "@" + Math.round(row.getBoundingClientRect().top - top)).join(" | ") : "(hidden)"; if (window.__places.at(-1)?.[1] !== seen) window.__places.push([Math.round(performance.now()), seen]); } requestAnimationFrame(tick); }; requestAnimationFrame(tick); })();`;

type Seen = readonly [number, string];

const STRIP = `document.querySelector('[role=group][aria-label="이번 주"]')`;
const CHOSEN = `${STRIP}?.querySelector("[aria-current=date]")?.getAttribute("aria-label")`;

/** The days given rows and an order: the day after tomorrow and the Thursday a week on are opened in the same page. */
const DAYS = [1, 3, 10];

/**
 * Writes two rows into each of `DAYS` and keeps for each an order of its rows that is the written one turned around; then
 * forgets what was read and opens the page again. The mock keeps its memory once something is written: a row is moved first.
 */
const seed = async (tab: Tab): Promise<void> => {
  await tab.evaluate(
    `document.querySelector("[data-slot=list-rows] > [data-slot=reorder-row] [data-move=down]").click()`,
  );
  await untilTrue(tab, `localStorage.getItem("nabom.mock.db.v3") !== null`);
  await wait(2500);
  await tab.evaluate(
    `(() => { const db = JSON.parse(localStorage.getItem("nabom.mock.db.v3")); const day = (offset) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date(Date.now() + offset * 86400000)); const like = db.items.find((item) => item.placement.kind === "date" && item.outcome === "open"); for (const offset of ${JSON.stringify(DAYS)}) { const on = day(offset); for (const at of [1, 2]) { const id = like.id.slice(0, -4) + String(7000 + offset * 10 + at); if (!db.items.some((item) => item.id === id)) db.items.push({ ...like, id, chainRoot: id, title: "순서 " + String(offset) + "-" + String(at), placement: { kind: "date", on } }); } const ids = db.items.filter((item) => item.placement.kind === "date" && item.placement.on === on).map((item) => item.id); db.orders = db.orders.filter((each) => each.list !== "day:" + on).concat([{ list: "day:" + on, order: ids.toReversed() }]); } localStorage.setItem("nabom.mock.db.v3", JSON.stringify(db)); })()`,
  );
  await tab.evaluate(
    `(async () => { for (const { name } of await indexedDB.databases()) { const db = await new Promise((done, fail) => { const open = indexedDB.open(name); open.onsuccess = () => done(open.result); open.onerror = fail; }); if (db.objectStoreNames.contains("queryCache")) await new Promise((done) => { const tx = db.transaction("queryCache", "readwrite"); tx.objectStore("queryCache").clear(); tx.oncomplete = done; }); db.close(); } })()`,
  );
  await tab.goto(await tab.evaluate<string>("location.href"));
  await untilTrue(tab, LIST_READY, 30_000);
};

/**
 * Another day opened by `go`, its order read late: what the list showed from the moment it was asked until the day was
 * drawn and a while after, what it showed before, and when the asking ended (`at`: a press, or a swipe's finger lifted).
 */
const open = async (
  tab: Tab,
  go: () => Promise<unknown>,
): Promise<{
  readonly before: string;
  readonly seen: ReadonlyArray<Seen>;
  /** Where each row stood at each frame the day was seen after it was asked, but for the day before's. */
  readonly placed: ReadonlyArray<Seen>;
  readonly at: number;
}> => {
  const day = await tab.evaluate<string>(CHOSEN);
  const before = (await tab.evaluate<ReadonlyArray<Seen>>("window.__rows")).at(-1)?.[1] ?? "";
  const standing = (await tab.evaluate<ReadonlyArray<Seen>>("window.__places")).at(-1)?.[1] ?? "";
  const from = await tab.evaluate<number>("performance.now()");
  await go();
  const at = await tab.evaluate<number>("performance.now()");
  await untilTrue(
    tab,
    `${CHOSEN} !== ${JSON.stringify(day)} && document.querySelector("[data-slot=day-scroll]")?.getAttribute("aria-busy") === "false"`,
    10_000,
  );
  await wait(2500);
  const seen = (await tab.evaluate<ReadonlyArray<Seen>>("window.__rows")).filter(
    ([time]) => time >= from,
  );
  const placed = (await tab.evaluate<ReadonlyArray<Seen>>("window.__places")).filter(
    ([time, places]) => time >= from && places !== standing && places !== "(hidden)",
  );
  return { before, seen, placed, at };
};

/** The rows the list stood in after the day was asked: every arrangement seen, the day before's and the hidden aside. */
const stood = (step: {
  readonly before: string;
  readonly seen: ReadonlyArray<Seen>;
}): ReadonlyArray<string> =>
  step.seen
    .map(([, names]) => names)
    .filter((names) => names !== step.before && names !== "(hidden)");

/** How long the day before's rows were still seen after the next day was asked, in ms. */
const lingered = (step: {
  readonly before: string;
  readonly seen: ReadonlyArray<Seen>;
  readonly at: number;
}): number => {
  const gone = step.seen.find(([, names]) => names !== step.before);
  return gone === undefined ? Infinity : gone[0] - step.at;
};

describe("schedule.list-order.33: a day whose order is read late", () => {
  test("schedule.list-order.33: at 384px with the order read 1.5s late, the rows stand once in the day's order when another day is opened by the week strip (another page, then the same page) and by a swipe of it, and the day before's rows are not left standing", async () => {
    const tab = await lab!.openWhen(
      "/day",
      384,
      805,
      LIST_READY,
      clockShim(NOW - Date.now()) + SLOW_ORDERS + RECORDER + PLACES,
    );
    await seed(tab);
    await wait(2000);
    // opened with nothing kept on the device: the rows stood once, in today's order
    expect(
      stood({ before: "", seen: await tab.evaluate<ReadonlyArray<Seen>>("window.__rows") }),
    ).toHaveLength(1);

    // tomorrow, pressed in the week strip: the day's page of a date
    const tomorrow = await open(tab, () =>
      tab.evaluate(
        `(() => { const days = [...${STRIP}.querySelectorAll("[data-fade-active] button")]; days[days.findIndex((day) => day.getAttribute("aria-current") === "date") + 1].click(); })()`,
      ),
    );
    expect(stood(tomorrow)).toHaveLength(1);
    expect(tomorrow.placed).toHaveLength(1);
    expect(lingered(tomorrow)).toBeLessThan(100);

    // two days on, pressed: the same page, another day's read
    const later = await open(tab, () =>
      tab.evaluate(
        `(() => { const days = [...${STRIP}.querySelectorAll("[data-fade-active] button")]; days[days.findIndex((day) => day.getAttribute("aria-current") === "date") + 2].click(); })()`,
      ),
    );
    await keep(tab, "day-order-late-384-pressed");
    expect(stood(later)).toHaveLength(1);
    expect(later.placed).toHaveLength(1);
    expect(stood(later)[0]?.startsWith("순서 3-2 | 순서 3-1")).toBe(true);
    expect(lingered(later)).toBeLessThan(100);

    // the week strip swiped to the next week: the same page, the Friday a week on
    const strip = await tab.evaluate<{ x: number; y: number }>(
      `(() => { const box = ${STRIP}.getBoundingClientRect(); return { x: box.left + box.width / 2, y: box.top + box.height / 2 }; })()`,
    );
    const swiped = await open(tab, async () => {
      await tab.touch("touchStart", strip.x + 120, strip.y);
      for (let step = 1; step <= 12; step += 1) {
        await tab.touch("touchMove", strip.x + 120 - step * 20, strip.y);
        await wait(16);
      }
      await tab.touch("touchEnd", strip.x - 120, strip.y);
    });
    await keep(tab, "day-order-late-384-swiped");
    expect(stood(swiped)).toHaveLength(1);
    expect(swiped.placed).toHaveLength(1);
    expect(stood(swiped)[0]?.startsWith("순서 10-2 | 순서 10-1")).toBe(true);
    expect(lingered(swiped)).toBeLessThan(100);
    await tab.close();
  }, 120_000);
});

describe("schedule.list-order.44: a day opened with nothing kept on the device, its order read after its plans", () => {
  test("schedule.list-order.44: at 384px with the order read 1.5s after the plans and no read kept on the device, the day is first seen with its rows in the order kept and they stand still from that frame", async () => {
    // the mock keeps the order the test before moved a row to (`seed`): this one moves it back to the written order and nothing is left to be re-ordered, so it starts from the seeded day
    await lab!.fresh();
    const tab = await lab!.openWhen(
      "/day",
      384,
      805,
      LIST_READY,
      clockShim(NOW - Date.now()) + SLOW_ORDERS + PLACES,
    );
    const written = await tab.evaluate<ReadonlyArray<string>>(
      `[...document.querySelectorAll("[data-slot=list-rows] > [data-slot=reorder-row]")].map((row) => row.dataset.name)`,
    );
    await seed(tab);
    await wait(2500);
    const places = await tab.evaluate<ReadonlyArray<Seen>>("window.__places");
    const stood = places.filter(([, seen]) => seen !== "(hidden)");
    // the first row was moved down one place: the order kept is not the written one, and it is what the first frame seen has
    const first = (stood[0]?.[1] ?? "").split(" | ").map((row) => row.replace(/@-?\d+$/, ""));
    expect(first).toEqual([written[1], written[0], ...written.slice(2)]);
    // and the rows stand where they are from that frame: not an arrangement more, not a row sliding into its place
    expect(stood).toHaveLength(1);
    await tab.close();
  }, 120_000);
});
